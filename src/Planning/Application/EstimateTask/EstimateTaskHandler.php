<?php

declare(strict_types=1);

namespace App\Planning\Application\EstimateTask;

use App\Planning\Application\TaskView;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\Transaction;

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
