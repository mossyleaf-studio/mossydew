<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement;

use App\Identity\Domain\User;

interface UnlockedAchievementRepository
{
    public function add(UnlockedAchievement $achievement): void;

    /**
     * @return list<UnlockedAchievement>
     */
    public function of(User $owner): array;
}
