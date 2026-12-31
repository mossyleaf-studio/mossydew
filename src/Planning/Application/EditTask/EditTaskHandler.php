<?php

declare(strict_types=1);

namespace App\Planning\Application\EditTask;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Planning\Application\TaskView;
use App\Planning\Domain\ProjectRepository;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class EditTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private ProjectRepository $projects,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(EditTask $command): TaskView
    {
        $user = $this->currentUser->get();

        return $this->atomicChange->apply(function () use ($command, $user): TaskView {
            $this->players->lockedOf($user);
            $task = $this->tasks->get($command->id);
            $task->rename($command->title);
            $task->describe($command->notes);
            null === $command->projectId ? $task->detach() : $task->fileUnder($this->projects->get($command->projectId));
            null === $command->dueOn ? $task->clearDeadline() : $task->dueBy($command->dueOn);
            $task->repeat($command->recurrence);
            $this->transaction->commit();

            return TaskView::of($task);
        });
    }
}
