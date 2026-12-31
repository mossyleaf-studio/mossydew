<?php

declare(strict_types=1);

namespace App\Progress\Application\ShowStatistics;

final readonly class OnTimeView
{
    public function __construct(
        public int $onTime,
        public int $late,
    ) {
    }
}
