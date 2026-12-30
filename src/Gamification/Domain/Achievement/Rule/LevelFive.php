<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 50)]
final readonly class LevelFive extends Threshold
{
    public function id(): string
    {
        return 'level_5';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->level;
    }

    protected function target(): int
    {
        return 5;
    }
}
