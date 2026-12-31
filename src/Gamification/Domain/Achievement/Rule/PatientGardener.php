<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 70)]
final readonly class PatientGardener extends Threshold
{
    public function id(): string
    {
        return 'plant_25';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->scheduleCompleted;
    }

    protected function target(): int
    {
        return 25;
    }
}
