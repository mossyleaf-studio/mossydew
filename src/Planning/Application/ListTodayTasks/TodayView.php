<?php

declare(strict_types=1);

namespace App\Planning\Application\ListTodayTasks;

use App\Planning\Application\TaskView;

final readonly class TodayView
{
    /**
     * @param list<TaskView>      $today
     * @param list<TaskView>      $earlier
     * @param list<TaskView>      $done
     * @param list<NextView>|null $next
     */
    public function __construct(
        public string $date,
        public array $today,
        public array $earlier,
        public array $done,
        public ?array $next,
        public ?bool $lowEnergy,
    ) {
    }
}
