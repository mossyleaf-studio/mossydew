<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Infrastructure\Github;

use App\Shared\Application\Changelog\Release;
use App\Shared\Infrastructure\Github\GithubReleases;
use App\Tests\Support\Json;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\Response\JsonMockResponse;
use Symfony\Component\HttpClient\Response\MockResponse;

final class GithubReleasesTest extends TestCase
{
    private const array RELEASE = ['tag_name' => 'v2030.01.15.0900', 'published_at' => '2030-01-15T09:00:00Z', 'body' => '### Features'];

    public function testOneRequestIsSentAndItsAnswerKeptForAnHour(): void
    {
        $requests = [];
        $client = new MockHttpClient(static function (string $method, string $url, array $options) use (&$requests): MockResponse {
            $requests[] = [$method, $url, Json::at($options, 'normalized_headers', 'user-agent', 0), Json::at($options, 'normalized_headers', 'accept', 0), \array_key_exists('authorization', Json::array($options, 'normalized_headers')), $options['timeout'], $options['max_duration'], $options['max_redirects']];

            return new JsonMockResponse([self::RELEASE, ['body' => null] + self::RELEASE]);
        });
        $clock = new MockClock();
        $gateway = new GithubReleases($client, new ArrayAdapter(clock: $clock));

        $first = $gateway->latest();
        $clock->sleep(3590);
        $second = $gateway->latest();

        self::assertSame([['GET', 'https://api.github.com/repos/mossyleaf-studio/mossydew/releases?per_page=30', 'User-Agent: mossydew', 'Accept: application/vnd.github+json', false, 2.0, 2.0, 0]], $requests);
        self::assertEquals([new Release('v2030.01.15.0900', '2030-01-15T09:00:00Z', '### Features'), new Release('v2030.01.15.0900', '2030-01-15T09:00:00Z', '')], $first);
        self::assertEquals($first, $second);

        $clock->sleep(20);
        $gateway->latest();

        self::assertSame(2, $client->getRequestsCount());
    }

    #[DataProvider('failures')]
    public function testAFailedReadIsUnavailableForAMinuteThenReadAgain(MockResponse $failure): void
    {
        $client = new MockHttpClient([$failure, new JsonMockResponse([self::RELEASE])]);
        $clock = new MockClock();
        $gateway = new GithubReleases($client, new ArrayAdapter(clock: $clock));

        $failed = $gateway->latest();
        $clock->sleep(50);
        $remembered = $gateway->latest();

        self::assertNull($failed);
        self::assertNull($remembered);
        self::assertSame(1, $client->getRequestsCount());

        $clock->sleep(20);
        $retried = $gateway->latest();

        self::assertCount(1, $retried ?? []);
    }

    /**
     * @return iterable<string, array{MockResponse}>
     */
    public static function failures(): iterable
    {
        yield 'error status' => [new JsonMockResponse([self::RELEASE], ['http_code' => 403])];
        yield 'not JSON' => [new MockResponse('<html>')];
        yield 'not a list' => [new JsonMockResponse(['first' => self::RELEASE])];
        yield 'not releases' => [new JsonMockResponse(['nope'])];
        yield 'no tag' => [new JsonMockResponse([['tag_name' => null] + self::RELEASE])];
        yield 'no date' => [new JsonMockResponse([['published_at' => null] + self::RELEASE])];
        yield 'body of another type' => [new JsonMockResponse([['body' => 1] + self::RELEASE])];
        yield 'transport failure' => [new MockResponse('', ['error' => (new TransportException('down'))->getMessage()])];
    }
}
