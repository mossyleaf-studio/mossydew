<?php

declare(strict_types=1);

namespace App\Planning\Application\ListDoneTasks;

use App\Planning\Application\TaskView;

final readonly class DoneDayView
{
    /**
     * @param list<TaskView> $tasks
     */
    public function __construct(
        public string $date,
        public array $tasks,
    ) {
    }
}
