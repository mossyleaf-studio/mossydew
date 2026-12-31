<?php

declare(strict_types=1);

namespace App\Planning\Infrastructure\Persistence\Doctrine;

use App\Identity\Domain\User;
use App\Planning\Application\ImportSuperProductivity\ImportSlot;
use Doctrine\DBAL\Connection;

final readonly class DoctrineImportSlot implements ImportSlot
{
    public const int NAMESPACE = 1;

    public function __construct(private Connection $connection)
    {
    }

    public function claim(User $owner): bool
    {
        return (bool) $this->connection->fetchOne('SELECT pg_try_advisory_xact_lock(?, hashtext(?))', [self::NAMESPACE, (string) $owner->id()]);
    }
}
