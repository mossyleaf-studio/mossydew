<?php

declare(strict_types=1);

namespace App\Planning\Infrastructure\Persistence\Doctrine;

use App\Planning\Application\TaskQueries;
use App\Planning\Domain\Project;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Shared\Infrastructure\Persistence\Doctrine\OwnerScope;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\QueryBuilder;
use Symfony\Bridge\Doctrine\Types\UlidType;
use Symfony\Component\Uid\Ulid;

final readonly class DoctrineTaskQueries implements TaskQueries
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private OwnerScope $scope,
    ) {
    }

    public function openForDay(\DateTimeImmutable $day): array
    {
        return $this->list($this->ordered()
            ->andWhere('t.completedAt IS NULL')
            ->andWhere('t.plannedOn <= :day OR (t.plannedOn IS NULL AND t.dueOn <= :day)')
            ->setParameter('day', $day, 'date_immutable'));
    }

    public function completedBetween(\DateTimeImmutable $from, \DateTimeImmutable $until): array
    {
        return $this->list($this->scoped()
            ->addSelect('project')
            ->leftJoin('t.project', 'project')
            ->andWhere('t.completedAt >= :from AND t.completedAt < :until')
            ->setParameter('from', $from, 'datetime_immutable')
            ->setParameter('until', $until, 'datetime_immutable')
            ->orderBy('t.completedAt', 'DESC')
            ->addOrderBy('t.id', 'DESC'));
    }

    public function lastCompletedBefore(\DateTimeImmutable $until): ?Task
    {
        return $this->list($this->scoped()
            ->andWhere('t.completedAt < :until')
            ->setParameter('until', $until, 'datetime_immutable')
            ->orderBy('t.completedAt', 'DESC')
            ->addOrderBy('t.id', 'DESC')
            ->setMaxResults(1))[0] ?? null;
    }

    public function openUpcomingBetween(\DateTimeImmutable $first, \DateTimeImmutable $last): array
    {
        return $this->list($this->ordered()
            ->andWhere('t.completedAt IS NULL')
            ->andWhere('t.plannedOn BETWEEN :first AND :last OR (t.plannedOn IS NULL AND t.dueOn BETWEEN :first AND :last)')
            ->setParameter('first', $first, 'date_immutable')
            ->setParameter('last', $last, 'date_immutable'));
    }

    public function openWithoutProject(): array
    {
        return $this->list($this->ordered()
            ->andWhere('t.completedAt IS NULL')
            ->andWhere('t.project IS NULL'));
    }

    public function ofProject(Project $project, \DateTimeImmutable $doneSince): array
    {
        return $this->list($this->ordered()
            ->andWhere('t.project = :project')
            ->andWhere('t.completedAt IS NULL OR t.completedAt >= :doneSince')
            ->setParameter('project', $project->id(), UlidType::NAME)
            ->setParameter('doneSince', $doneSince, 'datetime_immutable'));
    }

    public function open(): array
    {
        return $this->list($this->ordered()->andWhere('t.completedAt IS NULL'));
    }

    public function matching(?Project $project, ?bool $done, ?string $externalId): array
    {
        $query = $this->ordered();
        if (null !== $project) {
            $query->andWhere('t.project = :project')->setParameter('project', $project->id(), UlidType::NAME);
        }
        if (null !== $done) {
            $query->andWhere($done ? 't.completedAt IS NOT NULL' : 't.completedAt IS NULL');
        }
        if (null !== $externalId) {
            $query->andWhere('t.externalId = :externalId')->setParameter('externalId', $externalId);
        }

        return $this->tasks($query);
    }

    public function changedSince(?\DateTimeImmutable $moment): array
    {
        $query = $this->scoped()->orderBy('t.updatedAt', 'ASC')->addOrderBy('t.id', 'ASC');
        if (null !== $moment) {
            $query->andWhere('t.updatedAt >= :since')->setParameter('since', $moment, 'datetime_immutable');
        }

        return $this->tasks($query);
    }

    public function openCountByProject(): array
    {
        $rows = $this->scoped()
            ->select('IDENTITY(t.project) AS project, COUNT(t.id) AS open')
            ->andWhere('t.completedAt IS NULL')
            ->andWhere('t.project IS NOT NULL')
            ->groupBy('t.project')
            ->getQuery()
            ->getArrayResult();

        $counts = [];
        foreach ($rows as $row) {
            if (\is_array($row) && isset($row['project'], $row['open']) && \is_scalar($row['project']) && is_numeric($row['open'])) {
                $counts[(string) Ulid::fromString((string) $row['project'])] = (int) $row['open'];
            }
        }

        return $counts;
    }

    private function scoped(): QueryBuilder
    {
        return $this->scope->restrict($this->entityManager->createQueryBuilder()->select('t')->from(Task::class, 't'), 't');
    }

    private function ordered(): QueryBuilder
    {
        $priority = implode(' ', array_map(
            static fn (Quadrant $quadrant): string => \sprintf("WHEN '%s' THEN %d", $quadrant->value, $quadrant->priority()),
            Quadrant::cases(),
        ));

        return $this->scoped()
            ->addSelect('CASE WHEN t.completedAt IS NULL THEN 0 ELSE 1 END AS HIDDEN doneOrder')
            ->addSelect(\sprintf('CASE t.quadrant %s ELSE %d END AS HIDDEN quadrantOrder', $priority, Quadrant::UNSORTED_PRIORITY))
            ->orderBy('doneOrder', 'ASC')
            ->addOrderBy('quadrantOrder', 'ASC')
            ->addOrderBy('t.dueOn', 'ASC')
            ->addOrderBy('t.plannedOn', 'ASC')
            ->addOrderBy('t.title', 'ASC')
            ->addOrderBy('t.id', 'ASC');
    }

    /**
     * @return list<Task>
     */
    private function list(QueryBuilder $query): array
    {
        $tasks = $this->tasks($query);
        $this->loadSubtasks(array_values(array_filter($tasks, static fn (Task $task): bool => null === $task->parent())));
        $this->loadParents($tasks);

        return $tasks;
    }

    /**
     * @return list<Task>
     */
    private function tasks(QueryBuilder $query): array
    {
        $tasks = $query->getQuery()->getResult();

        return \is_array($tasks) ? array_values(array_filter($tasks, static fn (mixed $task): bool => $task instanceof Task)) : [];
    }

    /**
     * @param list<Task> $roots
     */
    private function loadSubtasks(array $roots): void
    {
        if ([] === $roots) {
            return;
        }
        $this->scope->restrict($this->entityManager->createQueryBuilder()
            ->select('PARTIAL t.{id}', 'subtask')
            ->from(Task::class, 't')
            ->leftJoin('t.subtasks', 'subtask')
            ->where('t.id IN (:ids)')
            ->setParameter('ids', self::ids($roots)), 't')
            ->getQuery()
            ->getResult();
    }

    /**
     * @param list<Task> $tasks
     */
    private function loadParents(array $tasks): void
    {
        $parents = array_filter(
            array_map(static fn (Task $task): ?Task => $task->parent(), $tasks),
            fn (?Task $parent): bool => null !== $parent && $this->entityManager->isUninitializedObject($parent),
        );
        if ([] === $parents) {
            return;
        }
        $this->scope->restrict($this->entityManager->createQueryBuilder()
            ->select('t')
            ->from(Task::class, 't')
            ->where('t.id IN (:ids)')
            ->setParameter('ids', array_values(array_unique(self::ids(array_values($parents))))), 't')
            ->getQuery()
            ->getResult();
    }

    /**
     * @param list<Task> $tasks
     *
     * @return list<string>
     */
    private static function ids(array $tasks): array
    {
        return array_map(static fn (Task $task): string => $task->id()->toRfc4122(), $tasks);
    }
}
