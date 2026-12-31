<?php

declare(strict_types=1);

namespace App\Planning\Infrastructure\Persistence\Doctrine;

use App\Identity\Domain\User;
use App\Planning\Application\RunBatch\BatchSlot;
use Doctrine\DBAL\Connection;

final readonly class DoctrineBatchSlot implements BatchSlot
{
    public const int NAMESPACE = 2;

    public function __construct(private Connection $connection)
    {
    }

    public function claim(User $owner): bool
    {
        return (bool) $this->connection->fetchOne('SELECT pg_try_advisory_lock(?, hashtext(?))', [self::NAMESPACE, (string) $owner->id()]);
    }

    public function release(User $owner): void
    {
        $this->connection->fetchOne('SELECT pg_advisory_unlock(?, hashtext(?))', [self::NAMESPACE, (string) $owner->id()]);
    }
}
