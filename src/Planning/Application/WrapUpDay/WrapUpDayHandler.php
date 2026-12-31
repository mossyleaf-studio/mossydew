<?php

declare(strict_types=1);

namespace App\Planning\Application\WrapUpDay;

use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Planning\Domain\Task;
use App\Shared\Application\Transaction;
use App\Shared\Domain\Day;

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
