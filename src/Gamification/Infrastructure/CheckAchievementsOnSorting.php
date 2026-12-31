<?php

declare(strict_types=1);

namespace App\Gamification\Infrastructure;

use App\Gamification\Application\AchievementCheck;
use App\Planning\Application\SortedTasks;

final readonly class CheckAchievementsOnSorting implements SortedTasks
{
    public function __construct(private AchievementCheck $achievements)
    {
    }

    public function announce(): void
    {
        ($this->achievements)();
    }
}
