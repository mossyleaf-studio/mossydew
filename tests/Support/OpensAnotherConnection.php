<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\DBAL\Tools\DsnParser;

trait OpensAnotherConnection
{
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
}
