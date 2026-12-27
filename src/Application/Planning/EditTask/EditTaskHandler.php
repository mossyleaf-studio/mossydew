<?php

declare(strict_types=1);

namespace App\Application\Planning\EditTask;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Planning\TaskView;
use App\Application\Transaction;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Planning\ProjectRepository;
use App\Domain\Planning\TaskRepository;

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
