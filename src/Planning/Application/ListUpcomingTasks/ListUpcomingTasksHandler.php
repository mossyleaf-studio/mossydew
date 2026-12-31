<?php

declare(strict_types=1);

namespace App\Planning\Application\ListUpcomingTasks;

use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Planning\Application\TaskView;
use App\Shared\Domain\Day;

final readonly class ListUpcomingTasksHandler
{
    public const int DAYS = 7;

    public function __construct(
        private TaskQueries $tasks,
        private Today $today,
    ) {
    }

    public function __invoke(?\DateTimeImmutable $from = null): UpcomingView
    {
        $today = $this->today->date();
        $first = null === $from ? $today : Day::accept($from);
        $last = $first->modify(\sprintf('+%d days', self::DAYS - 1));
        $days = [];
        for ($day = $first; $day <= $last; $day = $day->modify('+1 day')) {
            $days[] = (string) Day::format($day);
        }

        return new UpcomingView((string) Day::format($today), $days, TaskView::list($this->tasks->openUpcomingBetween($first, $last)));
    }
}
