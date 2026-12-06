<?php

declare(strict_types=1);

namespace App\Application\Planning\SpreadEarlierTasks;

use App\Application\Planning\TaskQueries;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Planning\EarlierSpread;
use App\Domain\Planning\Task;

final readonly class SpreadEarlierTasksHandler
{
    public function __construct(
        private TaskQueries $tasks,
        private Today $today,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(): int
    {
        $today = $this->today->date();
        $earlier = array_values(array_filter($this->tasks->openForDay($today), static fn (Task $task): bool => $task->waitsFromEarlier($today)));
        foreach ($earlier as $position => $task) {
            $task->planFor(EarlierSpread::dayFor($position, $today, $task->dueOn()));
        }
        $this->transaction->commit();

        return \count($earlier);
    }
}
