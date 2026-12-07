<?php

declare(strict_types=1);

namespace App\Application\Planning\EstimateTask;

use App\Application\Planning\TaskView;
use App\Application\Transaction;
use App\Domain\Planning\TaskRepository;

final readonly class EstimateTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(EstimateTask $command): TaskView
    {
        $task = $this->tasks->get($command->id);
        $task->estimate($command->minutes);
        $this->transaction->commit();

        return TaskView::of($task);
    }
}
