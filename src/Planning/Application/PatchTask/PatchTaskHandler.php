<?php

declare(strict_types=1);

namespace App\Planning\Application\PatchTask;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CallingApp;
use App\Identity\Application\CurrentUser;
use App\Planning\Application\Api\ExternalId;
use App\Planning\Domain\Exception\RevisionWithoutExternalId;
use App\Planning\Domain\ProjectRepository;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class PatchTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private ProjectRepository $projects,
        private CallingApp $app,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(PatchTask $command): void
    {
        $user = $this->currentUser->get();

        $this->atomicChange->apply(function () use ($command, $user): void {
            $this->players->lockedOf($user);
            $task = $this->tasks->get($command->id);
            $this->describe($task, $command);
            $this->schedule($task, $command);
            $this->file($task, $command);
            $this->revise($task, $command);
            $this->transaction->commit();
        });
    }

    private function describe(Task $task, PatchTask $command): void
    {
        if ($command->sends('title')) {
            $task->rename($command->title ?? '');
        }
        if ($command->sends('notes')) {
            $task->describe($command->notes);
        }
    }

    private function schedule(Task $task, PatchTask $command): void
    {
        if ($command->sends('plannedOn')) {
            null === $command->plannedOn ? $task->unplan() : $task->planFor($command->plannedOn);
        }
        if ($command->sends('dueOn')) {
            null === $command->dueOn ? $task->clearDeadline() : $task->dueBy($command->dueOn);
        }
    }

    private function file(Task $task, PatchTask $command): void
    {
        if ($command->sends('projectId')) {
            null === $command->projectId ? $task->detach() : $task->fileUnder($this->projects->get($command->projectId));
        }
    }

    private function revise(Task $task, PatchTask $command): void
    {
        if (!$command->sends('externalRevision')) {
            return;
        }
        if (null === ExternalId::ofCaller($task->externalId(), $this->app->externalIdPrefix())) {
            throw new RevisionWithoutExternalId();
        }
        $task->revise($command->externalRevision);
    }
}
