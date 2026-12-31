<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\AchievementRule;
use App\Gamification\Domain\Achievement\PlayerStats;

abstract readonly class Threshold implements AchievementRule
{
    public function isMetBy(PlayerStats $stats): bool
    {
        return $this->measure($stats) >= $this->target();
    }

    abstract protected function measure(PlayerStats $stats): int;

    abstract protected function target(): int;
}
