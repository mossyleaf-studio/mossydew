<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 90)]
final readonly class FieldTrip extends Threshold
{
    public function id(): string
    {
        return 'field_trip';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->expeditions;
    }

    protected function target(): int
    {
        return 1;
    }
}
