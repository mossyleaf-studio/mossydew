<?php

declare(strict_types=1);

namespace App\Planning\Application\ImportSuperProductivity;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Identity\Domain\User;
use App\Planning\Domain\Exception\ImportAlreadyRunning;
use App\Planning\Domain\ProjectRepository;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class ImportSuperProductivityHandler
{
    private const string PREFIX = 'sp:';

    public function __construct(
        private TaskRepository $tasks,
        private ProjectRepository $projects,
        private CurrentUser $currentUser,
        private Today $today,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private ImportSlot $slot,
    ) {
    }

    public function __invoke(ImportSuperProductivity $command): ImportReport
    {
        $owner = $this->currentUser->get();

        return $this->atomicChange->apply(function () use ($command, $owner): ImportReport {
            if (!$this->slot->claim($owner)) {
                throw new ImportAlreadyRunning();
            }
            $backup = ($command->backup)();
            $this->players->lockedOf($owner);

            return $this->import($backup, $owner);
        });
    }

    private function import(SuperProductivityBackup $backup, User $owner): ImportReport
    {
        $zone = $owner->zone();
        $today = $this->today->date();
        $now = $this->today->now();
        $linked = $this->tasks->linked(self::PREFIX);
        $projects = new ProjectsByName($this->projects, $owner, $now);
        $ranks = [];
        $imported = [];
        $skipped = 0;

        $sorted = $backup->tasks;
        usort($sorted, static fn (SuperProductivityTask $a, SuperProductivityTask $b): int => [null !== $a->parentId, $a->order] <=> [null !== $b->parentId, $b->order]);

        foreach ($sorted as $source) {
            if (isset($linked[self::PREFIX.$source->id])) {
                ++$skipped;
                continue;
            }

            $task = Task::create($owner, $source->title, $source->createdAt ?? $now);
            $task->linkTo(self::PREFIX.$source->id);
            $task->describe($source->notes);

            $parent = null === $source->parentId ? null : ($imported[$source->parentId] ?? $linked[self::PREFIX.$source->parentId] ?? null);
            if (null !== $parent && null === $parent->parent()) {
                $task->nestUnder($parent);
            } elseif (null !== $source->projectName) {
                $task->fileUnder($projects->named($source->projectName));
            }

            self::schedule($task, $source, $zone, $today);

            if ($source->urgent || $source->important) {
                $quadrant = Quadrant::of($source->urgent, $source->important);
                $ranks[$quadrant->value] ??= $this->tasks->nextRankIn($quadrant);
                $task->classify($quadrant, $ranks[$quadrant->value]++);
            }

            $this->tasks->add($task);
            $imported[$source->id] = $task;
        }

        $this->transaction->commit();

        return new ImportReport(count($imported), $skipped, $projects->created);
    }

    private static function schedule(Task $task, SuperProductivityTask $source, \DateTimeZone $zone, \DateTimeImmutable $today): void
    {
        $planned = $source->plannedOn($zone, $today);
        if (null !== $planned) {
            $task->planFor($planned);
        }
        $deadline = $source->dueOn($zone);
        if (null !== $deadline) {
            $task->dueBy($deadline);
        }
    }
}
