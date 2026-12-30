<?php

declare(strict_types=1);

namespace App\Planning\Application\ListUpcomingTasks;

use App\Planning\Application\TaskView;

final readonly class UpcomingView
{
    /**
     * @param list<string>   $days
     * @param list<TaskView> $tasks
     */
    public function __construct(
        public string $today,
        public array $days,
        public array $tasks,
    ) {
    }
}
