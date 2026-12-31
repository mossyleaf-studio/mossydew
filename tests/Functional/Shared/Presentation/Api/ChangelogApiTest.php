<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Presentation\Api;

use App\Tests\Support\FakeGithubReleases;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class ChangelogApiTest extends WebTestCase
{
    use SignsInClient;

    public function testTheReleasesComeNewestFirstWithTheirParsedNotes(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('GET', '/api/changelog');

        self::assertResponseIsSuccessful();
        $changelog = Json::decode((string) $client->getResponse()->getContent());
        self::assertTrue(Json::at($changelog, 'available'));
        self::assertSame(['v2030.01.15.0900', 'v2030.01.08.1000'], [Json::string($changelog, 'releases', 0, 'tag'), Json::string($changelog, 'releases', 1, 'tag')]);
        self::assertSame('2030-01-15T09:00:00Z', Json::string($changelog, 'releases', 0, 'publishedAt'));
        self::assertSame('Features', Json::string($changelog, 'releases', 0, 'sections', 0, 'title'));
        self::assertSame(['scope' => 'tasks', 'subject' => 'Plan a whole week at once', 'pullRequest' => 12], Json::at($changelog, 'releases', 0, 'sections', 0, 'items', 0));
    }

    public function testUnreachableGithubIsReportedAsUnavailable(): void
    {
        $client = self::signedInClient();
        self::testService(FakeGithubReleases::class)->breakDown();

        $client->jsonRequest('GET', '/api/changelog');

        self::assertResponseIsSuccessful();
        self::assertSame(['available' => false, 'releases' => []], Json::decode((string) $client->getResponse()->getContent()));
    }

    public function testTheListIsForSignedInUsersOnly(): void
    {
        $client = self::createClient();

        $client->jsonRequest('GET', '/api/changelog');

        self::assertResponseStatusCodeSame(401);
    }

    /**
     * @template T of object
     *
     * @param class-string<T> $class
     *
     * @return T
     */
    private static function testService(string $class): object
    {
        $service = self::getContainer()->get($class);
        self::assertInstanceOf($class, $service);

        return $service;
    }
}
