<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 75)]
final readonly class MorningDew extends Threshold
{
    public function id(): string
    {
        return 'dew_1000';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->dewGathered;
    }

    protected function target(): int
    {
        return 1_000;
    }
}
