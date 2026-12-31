<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Github;

use App\Shared\Application\Changelog\PublishedReleases;
use App\Shared\Application\Changelog\Release;
use Symfony\Contracts\Cache\CacheInterface;
use Symfony\Contracts\Cache\ItemInterface;
use Symfony\Contracts\HttpClient\Exception\ExceptionInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

final readonly class GithubReleases implements PublishedReleases
{
    private const string URL = 'https://api.github.com/repos/mossyleaf-studio/mossydew/releases?per_page=30';
    private const string CACHE_KEY = 'github.releases';
    private const int TTL = 3600;
    private const int FAILURE_TTL = 60;
    private const int TIME_LIMIT = 2;

    public function __construct(private HttpClientInterface $client, private CacheInterface $cache)
    {
    }

    public function latest(): ?array
    {
        $releases = $this->cache->get(self::CACHE_KEY, function (ItemInterface $item): ?array {
            try {
                $releases = $this->fetch();
            } catch (ExceptionInterface|\UnexpectedValueException) {
                $item->expiresAfter(self::FAILURE_TTL);

                return null;
            }
            $item->expiresAfter(self::TTL);

            return $releases;
        });
        if (null === $releases) {
            return null;
        }

        return array_map(static fn (array $release): Release => new Release($release['tag'], $release['publishedAt'], $release['body']), $releases);
    }

    /**
     * @return list<array{tag: string, publishedAt: string, body: string}>
     */
    private function fetch(): array
    {
        $response = $this->client->request('GET', self::URL, [
            'headers' => ['Accept' => 'application/vnd.github+json', 'User-Agent' => 'mossydew'],
            'max_redirects' => 0,
            'timeout' => self::TIME_LIMIT,
            'max_duration' => self::TIME_LIMIT,
        ]);
        if (200 !== $response->getStatusCode()) {
            throw new \UnexpectedValueException('releases unavailable');
        }
        $payload = $response->toArray();
        if (!array_is_list($payload)) {
            throw new \UnexpectedValueException('not a list of releases');
        }

        return array_map(self::release(...), $payload);
    }

    /**
     * @return array{tag: string, publishedAt: string, body: string}
     */
    private static function release(mixed $release): array
    {
        if (!\is_array($release)) {
            throw new \UnexpectedValueException('not a release');
        }
        $tag = $release['tag_name'] ?? null;
        $publishedAt = $release['published_at'] ?? null;
        $body = $release['body'] ?? '';
        if (!\is_string($tag) || !\is_string($publishedAt) || !\is_string($body)) {
            throw new \UnexpectedValueException('not a release');
        }

        return ['tag' => $tag, 'publishedAt' => $publishedAt, 'body' => $body];
    }
}
