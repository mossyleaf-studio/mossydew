<?php

declare(strict_types=1);

namespace App\Shared\Infrastructure\Persistence\Doctrine;

use App\Shared\Application\Transaction;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\Persistence\ManagerRegistry;

final readonly class DoctrineTransaction implements Transaction
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private ManagerRegistry $managers,
    ) {
    }

    public function commit(): void
    {
        $this->entityManager->flush();
    }

    public function discard(): void
    {
        $this->entityManager->isOpen() ? $this->entityManager->clear() : $this->managers->resetManager();
    }
}
