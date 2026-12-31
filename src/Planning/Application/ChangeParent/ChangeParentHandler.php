<?php

declare(strict_types=1);

namespace App\Planning\Application\ChangeParent;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Planning\Application\TaskView;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

final readonly class ChangeParentHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(ChangeParent $command): TaskView
    {
        $user = $this->currentUser->get();

        return $this->atomicChange->apply(function () use ($command, $user): TaskView {
            $this->players->lockedOf($user);
            $task = $this->tasks->get($command->id);
            null === $command->parentId ? $task->promote() : $task->nestUnder($this->tasks->get($command->parentId));
            $this->transaction->commit();

            return TaskView::of($task);
        });
    }
}
