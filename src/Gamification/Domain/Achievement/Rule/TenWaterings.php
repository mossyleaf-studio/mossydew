<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 80)]
final readonly class TenWaterings extends Threshold
{
    public function id(): string
    {
        return 'water_10';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->doFirstCompleted;
    }

    protected function target(): int
    {
        return 10;
    }
}
