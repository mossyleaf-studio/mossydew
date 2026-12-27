<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;

trait RunsMigrations
{
    private static function migrate(string $version, string $direction): void
    {
        $factory = self::getContainer()->get('doctrine.migrations.dependency_factory');
        $factory->getMigrationRepository()->getMigrations();
        $migration = $factory->getMigrationFactory()->createVersion($version);
        'up' === $direction ? $migration->up(new Schema()) : $migration->down(new Schema());
        foreach ($migration->getSql() as $query) {
            self::database()->executeStatement($query->getStatement(), array_values($query->getParameters()));
        }
        self::entities()->clear();
    }

    private static function database(): Connection
    {
        return self::getContainer()->get(Connection::class);
    }

    private static function entities(): EntityManagerInterface
    {
        return self::getContainer()->get(EntityManagerInterface::class);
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
