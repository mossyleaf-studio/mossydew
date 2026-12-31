<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Presentation\Api;

use App\Tests\Support\Json;
use App\Tests\Support\MeasuresProcessorTime;
use App\Tests\Support\RecordsStatements;
use App\Tests\Support\SignsInClient;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class BatchCostTest extends WebTestCase
{
    use MeasuresProcessorTime;
    use RecordsStatements;
    use SignsInClient;

    private const int STATEMENTS_PER_CREATE = 8;

    public function testEachCreateOfABatchSendsTheSameFewStatements(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $client->disableReboot();
        self::create($client, $token, 'warm', 5);

        $count = fn (string $prefix, int $size): int => \count($this->statements(static fn () => self::create($client, $token, $prefix, $size)));
        [$five, $ten, $twenty] = [$count('a', 5), $count('b', 10), $count('c', 20)];

        self::assertSame($twenty - $ten, 2 * ($ten - $five), "$five, $ten, $twenty statements for 5, 10, 20 creates");
        self::assertLessThanOrEqual(self::STATEMENTS_PER_CREATE, ($ten - $five) / 5);
    }

    #[Group('timing')]
    public function testTwoHundredCreatesStayWellUnderTheClientsTimeout(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);

        $start = self::cpuSeconds();
        $results = self::create($client, $token, 'task', 200);

        self::assertLessThan(5.0, self::cpuSeconds() - $start);
        self::assertSame(array_fill(0, 200, 201), array_column($results, 'status'));
    }

    private static function token(KernelBrowser $client): string
    {
        $client->jsonRequest('POST', '/api/tokens', ['name' => 'MossyTrunk']);

        return Json::string(json_decode((string) $client->getResponse()->getContent(), true), 'token');
    }

    /** @return array<mixed> */
    private static function create(KernelBrowser $client, string $token, string $prefix, int $size): array
    {
        $operations = array_map(static fn (int $number): array => ['op' => 'create', 'title' => "Task $number", 'externalId' => "$prefix-$number"], range(1, $size));
        $client->jsonRequest('POST', '/api/v1/tasks/batch', ['operations' => $operations], ['HTTP_AUTHORIZATION' => "Bearer $token"]);
        self::assertResponseIsSuccessful();

        return Json::array(json_decode((string) $client->getResponse()->getContent(), true), 'results');
    }
}
