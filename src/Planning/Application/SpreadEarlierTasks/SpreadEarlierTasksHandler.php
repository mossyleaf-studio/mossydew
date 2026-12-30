<?php

declare(strict_types=1);

namespace App\Planning\Application\SpreadEarlierTasks;

use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Planning\Domain\EarlierSpread;
use App\Planning\Domain\Task;
use App\Shared\Application\Transaction;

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
