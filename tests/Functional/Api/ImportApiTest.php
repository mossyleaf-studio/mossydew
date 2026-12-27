<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use App\Tests\Support\SuperProductivityBackups;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ImportApiTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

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
}
