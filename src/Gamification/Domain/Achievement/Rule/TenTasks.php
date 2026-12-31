<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 120)]
final readonly class TenTasks extends Threshold
{
    public function id(): string
    {
        return 'ten_tasks';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->tasksCompleted;
    }

    protected function target(): int
    {
        return 10;
    }
}
