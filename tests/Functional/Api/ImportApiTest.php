<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Domain\Identity\User;
use App\Infrastructure\Persistence\Doctrine\DoctrineImportSlot;
use App\Infrastructure\Security\SecurityUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use App\Tests\Support\SuperProductivityBackups;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\DBAL\Tools\DsnParser;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ImportApiTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

    private const string URL = '/api/imports/super-productivity';

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testImportsASuperProductivityBackup(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/imports/super-productivity', SuperProductivityBackups::sample());
        self::assertResponseIsSuccessful();
        self::assertSame(['imported' => 6, 'skipped' => 0, 'projects' => 2], Json::decode((string) $client->getResponse()->getContent()));

        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertStringContainsString('Book the vet', (string) $client->getResponse()->getContent());
    }

    #[TestWith(['dueDay', '"9999-12-31"', '9999-12-31'])]
    #[TestWith(['dueWithTime', '316516636800000', '12000-01-06'])]
    public function testADayOutOfRangeRefusesTheWholeImport(string $field, string $value, string $day): void
    {
        $client = self::signedInClient();
        $backup = json_encode(SuperProductivityBackups::sample(), \JSON_THROW_ON_ERROR);
        $broken = preg_replace('/"'.$field.'":("[^"]*"|\d+)/', '"'.$field.'":'.$value, $backup, 1, $replaced);
        self::assertSame(1, $replaced);

        $client->jsonRequest('POST', '/api/imports/super-productivity', Json::decode((string) $broken));
        self::assertResponseStatusCodeSame(422);
        self::assertSame("“{$day}” is out of range: pick a day from 2000-01-01 to 2099-12-31.", Json::string(Json::decode((string) $client->getResponse()->getContent()), 'detail'));

        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));
        $client->jsonRequest('GET', '/api/projects');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));
    }

    public function testATaskTitledOnlyWithASpecialSpaceIsSkippedAndTheOthersAreImported(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/imports/super-productivity', ['task' => ['entities' => ['a' => ['title' => "\u{00A0}"], 'b' => ['title' => 'ok']]]]);
        self::assertResponseIsSuccessful();
        self::assertSame(['imported' => 1, 'skipped' => 0, 'projects' => 0], Json::decode((string) $client->getResponse()->getContent()));

        $client->jsonRequest('GET', '/api/tasks/inbox');
        $listed = $client->getResponse();
        $inbox = Json::decode((string) $listed->getContent());
        self::assertCount(1, $inbox);
        self::assertSame('ok', Json::string($inbox, 0, 'title'));
    }

    public function testABackupOfBlankTitlesImportsNothing(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/imports/super-productivity', [
            'project' => ['entities' => ['p' => ['title' => 'Home']]],
            'task' => ['entities' => ['a' => ['title' => "\u{3000}", 'projectId' => 'p'], 'b' => ['title' => "\u{202F}\u{0001}"]]],
        ]);
        self::assertResponseIsSuccessful();
        self::assertSame(['imported' => 0, 'skipped' => 0, 'projects' => 0], Json::decode((string) $client->getResponse()->getContent()));

        $client->jsonRequest('GET', '/api/projects');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));
    }

    public function testRefusesAnotherFile(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/imports/super-productivity', ['hello' => 'world']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('This file is not a Super Productivity backup. Export one from Super Productivity’s settings.', Json::string(Json::decode((string) $client->getResponse()->getContent()), 'detail'));
    }

    public function testRefusesMoreThanFiveThousandOpenTasksAndCreatesNothing(): void
    {
        $client = self::signedInClient();
        $backup = SuperProductivityBackups::large(5001);
        $backup['project'] = ['entities' => ['p' => ['title' => 'Home']]];
        $backup['task']['entities']['t0']['projectId'] = 'p';

        $client->jsonRequest('POST', self::URL, $backup);
        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame('Up to 5,000 open tasks in one import. Finish or delete some in Super Productivity, then export again.', self::detail($client));

        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));
        $client->jsonRequest('GET', '/api/projects');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));
    }

    public function testFiveThousandOpenTasksGoThroughWhateverIsDoneOrUntitled(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', self::URL, SuperProductivityBackups::large(5000, 20, 20));

        self::assertResponseIsSuccessful();
        self::assertSame(['imported' => 5000, 'skipped' => 0, 'projects' => 0], Json::decode((string) $client->getResponse()->getContent()));
    }

    #[TestWith([0, 200])]
    #[TestWith([1, 413])]
    public function testTheImportBodyIsLimitedToSixteenMebibytes(int $over, int $status): void
    {
        $client = self::signedInClient();

        self::raw($client, self::padded(16_777_216 + $over));

        self::assertResponseStatusCodeSame($status);
    }

    public function testABodyDeclaredTooLargeIsRefusedInFrench(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('PUT', '/api/me/language', ['language' => 'fr']);

        self::raw($client, '{', ['CONTENT_LENGTH' => '16777217']);

        self::assertResponseStatusCodeSame(413);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame('C’est trop volumineux : la limite est de 16 Mio.', self::detail($client));
    }

    public function testASecondImportOfTheSameUserIsRefusedWhileOneRuns(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $other = self::otherConnection();
        $other->beginTransaction();
        self::assertTrue(self::claim($other, $user));

        self::raw($client, 'not even JSON');
        self::assertResponseStatusCodeSame(422);
        self::assertSame('An import is already running. Wait for it to finish, then try again.', self::detail($client));

        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('POST', self::URL, SuperProductivityBackups::sample());
        self::assertResponseIsSuccessful();

        $other->rollBack();
        $client->loginUser(SecurityUser::fromUser($user));
        $client->jsonRequest('POST', self::URL, SuperProductivityBackups::sample());
        self::assertResponseIsSuccessful();
    }

    public function testAFailedImportFreesTheUserToStartAnother(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $backup = SuperProductivityBackups::large(2);
        $backup['task']['entities']['t1']['dueDay'] = '9999-12-31';

        $client->jsonRequest('POST', self::URL, $backup);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], Json::decode((string) $client->getResponse()->getContent()));

        $other = self::otherConnection();
        $other->beginTransaction();
        self::assertTrue(self::claim($other, $user));
        $other->rollBack();
    }

    private static function otherConnection(): Connection
    {
        $url = $_SERVER['DATABASE_URL'] ?? null;
        self::assertIsString($url);
        $database = self::getContainer()->get(Connection::class)->getDatabase();
        self::assertIsString($database);
        $params = (new DsnParser(['postgresql' => 'pdo_pgsql']))->parse($url);
        $params['dbname'] = $database;

        return DriverManager::getConnection($params);
    }

    private static function claim(Connection $connection, User $user): bool
    {
        return (bool) $connection->fetchOne('SELECT pg_try_advisory_xact_lock(?, hashtext(?))', [DoctrineImportSlot::NAMESPACE, (string) $user->id()]);
    }

    /**
     * @param array<string, string> $server
     */
    private static function raw(KernelBrowser $client, string $content, array $server = []): void
    {
        $client->request('POST', self::URL, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', ...$server], content: $content);
    }

    private static function padded(int $bytes): string
    {
        $empty = '{"task":{"entities":{}},"pad":""}';

        return substr($empty, 0, -2).str_repeat('a', $bytes - strlen($empty)).'"}';
    }

    private static function detail(KernelBrowser $client): string
    {
        return Json::string(Json::decode((string) $client->getResponse()->getContent()), 'detail');
    }
}
