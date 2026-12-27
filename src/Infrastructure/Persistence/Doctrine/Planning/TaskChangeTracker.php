<?php

declare(strict_types=1);

namespace App\Infrastructure\Persistence\Doctrine\Planning;

use App\Domain\Planning\Project;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskTombstone;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Events;
use Psr\Clock\ClockInterface;
use Symfony\Bridge\Doctrine\Types\UlidType;

#[AsDoctrineListener(event: Events::onFlush)]
final readonly class TaskChangeTracker
{
    public function __construct(private ClockInterface $clock)
    {
    }

    public function onFlush(OnFlushEventArgs $event): void
    {
        $entityManager = $event->getObjectManager();
        $unitOfWork = $entityManager->getUnitOfWork();
        $now = $this->clock->now();

        foreach ([...$unitOfWork->getScheduledEntityInsertions(), ...$unitOfWork->getScheduledEntityUpdates()] as $entity) {
            if ($entity instanceof Task) {
                $entity->touch($now);
                $unitOfWork->recomputeSingleEntityChangeSet($entityManager->getClassMetadata(Task::class), $entity);
            }
        }

        foreach ($unitOfWork->getScheduledEntityDeletions() as $entity) {
            if ($entity instanceof Task) {
                $tombstone = TaskTombstone::of($entity, $now);
                $entityManager->persist($tombstone);
                $unitOfWork->computeChangeSet($entityManager->getClassMetadata(TaskTombstone::class), $tombstone);
            }
            if ($entity instanceof Project) {
                $this->touchTasksOf($entityManager, $entity, $now);
            }
        }
    }

    private function touchTasksOf(EntityManagerInterface $entityManager, Project $project, \DateTimeImmutable $now): void
    {
        $entityManager->createQueryBuilder()
            ->update(Task::class, 't')
            ->set('t.updatedAt', ':now')
            ->where('t.project = :project')
            ->setParameter('now', $now, 'datetime_immutable')
            ->setParameter('project', $project->id(), UlidType::NAME)
            ->getQuery()
            ->execute();
    }
}
