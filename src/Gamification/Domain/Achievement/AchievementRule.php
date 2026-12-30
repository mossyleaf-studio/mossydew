<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement;

interface AchievementRule
{
    public function id(): string;

    public function isMetBy(PlayerStats $stats): bool;
}
