<?php

declare(strict_types=1);

namespace App\Progress\Application\ShowStatistics;

final readonly class TotalsView
{
    public function __construct(
        public int $completed,
        public int $completedThisWeek,
        public int $completedThisMonth,
        public int $open,
        public int $overdue,
    ) {
    }
}
