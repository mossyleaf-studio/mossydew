<?php

declare(strict_types=1);

namespace App\Application\Planning\AddSubtask;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Planning\TaskRepository;

final readonly class AddSubtaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private Today $today,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(AddSubtask $command): TaskView
    {
        $user = $this->currentUser->get();

        return $this->atomicChange->apply(function () use ($command, $user): TaskView {
            $this->players->lockedOf($user);
            $subtask = $this->tasks->get($command->parentId)->addSubtask($command->title, $this->today->now());
            $this->tasks->add($subtask);
            $this->transaction->commit();

            return TaskView::of($subtask);
        });
    }
}
