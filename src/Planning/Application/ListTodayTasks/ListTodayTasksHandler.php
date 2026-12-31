<?php

declare(strict_types=1);

namespace App\Planning\Application\ListTodayTasks;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Planning\Application\TaskView;
use App\Planning\Domain\NextTaskPolicy;
use App\Planning\Domain\Task;
use App\Shared\Domain\Day;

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
        $lowEnergy = $user->settings()->adhdMode ? $user->hasLowEnergy($this->today->now()) : null;

        return new TodayView(
            (string) Day::format($today),
            TaskView::list(array_values(array_filter($open, static fn (Task $task): bool => !$task->waitsFromEarlier($today)))),
            TaskView::list(array_values(array_filter($open, static fn (Task $task): bool => $task->waitsFromEarlier($today)))),
            TaskView::list($this->tasks->completedBetween(Day::startOf($today, $zone), Day::startOf($today->modify('+1 day'), $zone))),
            null === $lowEnergy ? null : array_map(NextView::of(...), $this->policy->suggest($open, $today, $lowEnergy)),
            $lowEnergy,
        );
    }
}
