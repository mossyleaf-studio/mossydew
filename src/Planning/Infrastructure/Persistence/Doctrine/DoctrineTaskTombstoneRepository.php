<?php

declare(strict_types=1);

namespace App\Planning\Infrastructure\Persistence\Doctrine;

use App\Planning\Domain\TaskTombstone;
use App\Planning\Domain\TaskTombstoneRepository;
use App\Shared\Infrastructure\Persistence\Doctrine\OwnerScope;
use Doctrine\ORM\EntityManagerInterface;

final readonly class DoctrineTaskTombstoneRepository implements TaskTombstoneRepository
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private OwnerScope $scope,
    ) {
    }

    public function since(\DateTimeImmutable $moment): array
    {
        return $this->scope->restrict($this->entityManager->createQueryBuilder()->select('d')->from(TaskTombstone::class, 'd'), 'd')
            ->andWhere('d.deletedAt >= :since')
            ->setParameter('since', $moment, 'datetime_immutable')
            ->orderBy('d.deletedAt', 'ASC')
            ->addOrderBy('d.taskId', 'ASC')
            ->getQuery()
            ->getResult();
    }
}
