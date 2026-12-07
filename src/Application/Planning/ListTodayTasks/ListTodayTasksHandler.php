<?php

declare(strict_types=1);

namespace App\Application\Planning\ListTodayTasks;

use App\Application\Identity\CurrentUser;
use App\Application\Planning\TaskQueries;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Domain\Planning\NextTaskPolicy;
use App\Domain\Planning\Task;
use App\Domain\Shared\Day;

final readonly class ListTodayTasksHandler
{
    public function __construct(
        private TaskQueries $tasks,
        private Today $today,
        private CurrentUser $currentUser,
        private NextTaskPolicy $policy,
    ) {
    }

    public function __invoke(): TodayView
    {
        $today = $this->today->date();
        $user = $this->currentUser->get();
        $zone = $user->zone();
        $open = $this->tasks->openForDay($today);
        $lowEnergy = $user->usesAdhdMode() ? $user->hasLowEnergy($this->today->now()) : null;

        return new TodayView(
            (string) Day::format($today),
            TaskView::list(array_values(array_filter($open, static fn (Task $task): bool => !$task->waitsFromEarlier($today)))),
            TaskView::list(array_values(array_filter($open, static fn (Task $task): bool => $task->waitsFromEarlier($today)))),
            TaskView::list($this->tasks->completedBetween(Day::startOf($today, $zone), Day::startOf($today->modify('+1 day'), $zone))),
            null === $lowEnergy ? null : array_map(NextView::of(...), \array_slice($this->policy->suggest($open, $today, $lowEnergy), 0, 5)),
            $lowEnergy,
        );
    }
}
