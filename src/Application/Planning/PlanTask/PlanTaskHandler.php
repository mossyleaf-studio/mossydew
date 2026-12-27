<?php

declare(strict_types=1);

namespace App\Application\Planning\PlanTask;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Planning\TaskRepository;

final readonly class PlanTaskHandler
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

    public function __invoke(PlanTask $command): TaskView
    {
        $user = $this->currentUser->get();

        return $this->atomicChange->apply(function () use ($command, $user): TaskView {
            $this->players->lockedOf($user);
            $task = $this->tasks->get($command->id);
            $day = $command->when->resolve($this->today->date(), $command->date);
            foreach ([$task, ...($command->withSubtasks ? $task->openSubtasks() : [])] as $each) {
                null === $day ? $each->unplan() : $each->planFor($day);
            }
            $this->transaction->commit();

            return TaskView::of($task);
        });
    }
}
