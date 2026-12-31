<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Reward;
use App\Planning\Domain\Task;

final readonly class TaskRewards
{
    /**
     * @param list<Task> $rewarded
     */
    public function __construct(
        public array $rewarded,
        public ?Reward $total,
        public ?int $leveledUpTo,
        public int $levelsCrossed,
    ) {
    }
}
