<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 30)]
final readonly class MonthStreak extends Threshold
{
    public function id(): string
    {
        return 'streak_30';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->bestStreak;
    }

    protected function target(): int
    {
        return 30;
    }
}
