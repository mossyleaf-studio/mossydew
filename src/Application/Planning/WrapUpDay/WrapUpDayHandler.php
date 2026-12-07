<?php

declare(strict_types=1);

namespace App\Application\Planning\WrapUpDay;

use App\Application\Planning\TaskQueries;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Planning\Task;
use App\Domain\Shared\Day;

final readonly class WrapUpDayHandler
{
    public function __construct(
        private TaskQueries $tasks,
        private Today $today,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(): WrappedUpDay
    {
        $today = $this->today->date();
        $moved = array_values(array_filter($this->tasks->openForDay($today), static fn (Task $task): bool => $task->waitsForTomorrow($today)));
        foreach ($moved as $task) {
            $task->planFor($today->modify('+1 day'));
        }
        $this->transaction->commit();

        return new WrappedUpDay((string) Day::format($today), array_map(static fn (Task $task): string => (string) $task->id(), $moved));
    }
}
