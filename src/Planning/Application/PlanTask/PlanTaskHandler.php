<?php

declare(strict_types=1);

namespace App\Planning\Application\PlanTask;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskView;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;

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
