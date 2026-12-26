<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Domain\Identity\User;
use App\Domain\Planning\Task;
use App\Infrastructure\Security\SecurityUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Uid\Ulid;

final class InjustRemovalTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

    private const string MIGRATION = 'DoctrineMigrations\\Version20261224120000';
    private const string PREFIX = 'api:4767ea548e52f7ba:';

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    #[TestWith(['PUT', '/integrations/injust/feed', '/anything'])]
    #[TestWith(['GET', '/integrations/injust/journal', '/anything'])]
    #[TestWith(['GET', '/api/integrations/injust', '/api/anything'])]
    #[TestWith(['POST', '/api/integrations/injust/token', '/api/anything'])]
    #[TestWith(['DELETE', '/api/integrations/injust/token', '/api/anything'])]
    public function testTheOldAddressesAnswerLikeUnknownOnes(string $method, string $old, string $unknown): void
    {
        $client = self::createClient();
        $status = static function (string $url, ?string $bearer = null) use ($client, $method): int {
            $client->request($method, $url, server: null === $bearer ? [] : ['HTTP_AUTHORIZATION' => "Bearer $bearer"]);

            return $client->getResponse()->getStatusCode();
        };

        foreach ([null, 'mdw_'.str_repeat('0', 48)] as $bearer) {
            self::assertSame($status($unknown, $bearer), $status($old, $bearer));
        }
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        self::assertSame($status($unknown), $status($old));
    }

    public function testAFormerTokenOpensNeitherTheApiNorTheWidget(): void
    {
        $client = self::createClient();

        foreach (['/api/v1/projects', '/widget/today'] as $url) {
            $client->request('GET', $url, server: ['HTTP_AUTHORIZATION' => 'Bearer mdw_'.str_repeat('0', 48)]);
            self::assertResponseStatusCodeSame(401, $url);
        }
    }

    public function testTheMigrationHandsTheOldTasksOverToTheAppNamedInjustRelease(): void
    {
        $client = self::createClient();
        $client->disableReboot();
        $user = self::createUser();
        $other = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $injust = self::token($client, 'injust RELEASE');
        $script = self::token($client, 'Script');
        $client->getCookieJar()->clear();

        self::migrate('down');
        self::assertSame(['access_token', 'injust_event', 'injust_link'], self::oldTables());
        $cover = self::linked($user, 'injust:step:cover', 'a1');
        $deleted = self::linked($user, 'injust:step:deleted', 'b2', done: true);
        $twin = self::linked($user, self::PREFIX.'step:cover', 'c3');
        $theirs = self::linked($other, 'injust:step:cover', 'd4');
        $group = self::linked($user, 'injust-group:release:1', null);
        $subtask = $group->addSubtask('Mine', new \DateTimeImmutable('2026-10-06 08:00 UTC'));
        $subtask->complete(new \DateTimeImmutable('2026-10-06 08:00 UTC'));
        $untouched = [
            self::linked($user, 'sp:abc', null),
            self::linked($user, 'api:0123456789abcdef:step:cover', 'e5'),
            self::linked($other, self::PREFIX.'step:other', 'f6'),
            self::linked($user, null, null),
        ];
        self::entities()->flush();
        $deletedId = (string) $deleted->id();
        self::entities()->remove($deleted);
        self::entities()->flush();
        $before = self::stored();

        self::freezeAt('2026-10-06 09:00 UTC');
        self::migrate('up');

        self::assertSame([], self::oldTables());
        $expected = $before;
        $expected['tasks'][(string) $cover->id()]['external_id'] = self::PREFIX.'step:cover';
        $expected['tasks'][(string) $theirs->id()]['external_id'] = self::PREFIX.'step:cover';
        $expected['tasks'][(string) $twin->id()]['external_id'] = null;
        $expected['tasks'][(string) $group->id()]['external_id'] = null;
        $expected['deleted'][$deletedId]['external_id'] = self::PREFIX.'step:deleted';
        self::assertSame($expected, self::stored());
        self::assertArrayHasKey((string) $subtask->id(), $expected['tasks']);
        foreach ($untouched as $task) {
            self::assertArrayHasKey((string) $task->id(), $expected['tasks']);
        }

        $found = self::call($client, $injust, 'GET', '/api/v1/tasks?externalId=step:cover');
        self::assertSame([(string) $cover->id()], array_column($found, 'id'));
        self::assertSame(['step:cover'], array_column($found, 'externalId'));
        self::assertSame(['a1'], array_column($found, 'externalRevision'));
        $again = self::call($client, $injust, 'POST', '/api/v1/tasks', ['title' => 'Renamed', 'externalId' => 'step:cover']);
        self::assertSame(Json::at($found, '0'), $again);
        self::assertSame([], self::call($client, $script, 'GET', '/api/v1/tasks?externalId=step:cover'));
        self::assertNull(Json::at(self::call($client, $script, 'GET', '/api/v1/tasks/'.$cover->id()), 'externalId'));
        $changes = self::call($client, $injust, 'GET', '/api/v1/tasks/changes?since='.rawurlencode('2026-10-06T08:30:00+00:00'));
        self::assertSame([[], []], [Json::at($changes, 'changed'), Json::at($changes, 'deleted')]);
        $all = Json::array(self::call($client, $injust, 'GET', '/api/v1/tasks/changes'), 'changed');
        self::assertCount(\count($expected['tasks']) - 2, $all);
        $gone = Json::array(self::call($client, $injust, 'GET', '/api/v1/tasks/changes?since='.rawurlencode('2026-10-06T07:00:00+00:00')), 'deleted');
        self::assertSame([['id' => $deletedId, 'externalId' => 'step:deleted', 'deletedAt' => '2026-10-06T08:00:00+00:00', 'completedAt' => '2026-10-06T08:00:00+00:00']], $gone);

        $migrated = self::stored();
        self::migrate('down');

        self::assertSame(['access_token', 'injust_event', 'injust_link'], self::oldTables());
        $restored = $migrated;
        foreach ([(string) $cover->id(), (string) $theirs->id()] as $id) {
            $restored['tasks'][$id]['external_id'] = 'injust:step:cover';
        }
        $restored['tasks'][(string) $untouched[2]->id()]['external_id'] = 'injust:step:other';
        $restored['deleted'][$deletedId]['external_id'] = 'injust:step:deleted';
        self::assertSame($restored, self::stored());
    }

    private static function migrate(string $direction): void
    {
        $factory = self::getContainer()->get('doctrine.migrations.dependency_factory');
        $factory->getMigrationRepository()->getMigrations();
        $migration = $factory->getMigrationFactory()->createVersion(self::MIGRATION);
        'up' === $direction ? $migration->up(new Schema()) : $migration->down(new Schema());
        foreach ($migration->getSql() as $query) {
            self::database()->executeStatement($query->getStatement());
        }
        self::entities()->clear();
    }

    private static function linked(User $user, ?string $externalId, ?string $revision, bool $done = false): Task
    {
        $owner = self::entities()->find(User::class, $user->id());
        self::assertNotNull($owner);
        $task = Task::create($owner, 'Cover', new \DateTimeImmutable('2026-10-06 08:00 UTC'));
        if (null !== $externalId) {
            $task->linkTo($externalId, $revision);
        }
        if ($done) {
            $task->complete(new \DateTimeImmutable('2026-10-06 08:00 UTC'));
        }
        self::entities()->persist($task);

        return $task;
    }

    /**
     * @return array{tasks: array<string, array<string, mixed>>, deleted: array<string, array<string, mixed>>}
     */
    private static function stored(): array
    {
        $rows = static function (string $sql): array {
            $byId = [];
            foreach (self::database()->fetchAllAssociative($sql) as $row) {
                $id = $row['id'];
                \assert(\is_string($id));
                $byId[(string) Ulid::fromString($id)] = $row;
            }

            return $byId;
        };

        return [
            'tasks' => $rows('SELECT id, title, parent_id, completed_at, external_id, external_revision, updated_at FROM task ORDER BY id'),
            'deleted' => $rows('SELECT task_id AS id, external_id, deleted_at FROM task_tombstone ORDER BY task_id'),
        ];
    }

    /**
     * @return list<mixed>
     */
    private static function oldTables(): array
    {
        return self::database()->fetchFirstColumn("SELECT table_name FROM information_schema.tables WHERE table_name IN ('access_token', 'injust_event', 'injust_link') ORDER BY 1");
    }

    private static function database(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    private static function entities(): EntityManagerInterface
    {
        return self::getContainer()->get(EntityManagerInterface::class);
    }

    private static function token(KernelBrowser $client, string $name): string
    {
        $client->jsonRequest('POST', '/api/tokens', ['name' => $name]);
        self::assertResponseStatusCodeSame(201);

        return Json::string(Json::decode((string) $client->getResponse()->getContent()), 'token');
    }

    /**
     * @param array<string, mixed>|null $body
     *
     * @return array<mixed>
     */
    private static function call(KernelBrowser $client, string $token, string $method, string $url, ?array $body = null): array
    {
        $client->request($method, $url, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_AUTHORIZATION' => "Bearer $token"], content: null === $body ? null : (string) json_encode($body));
        self::assertResponseIsSuccessful();

        return Json::decode((string) $client->getResponse()->getContent());
    }
}
