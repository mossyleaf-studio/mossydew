<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Achievement\Rule;

use App\Gamification\Domain\Achievement\PlayerStats;
use Symfony\Component\DependencyInjection\Attribute\AsTaggedItem;

#[AsTaggedItem(priority: 100)]
final readonly class MatrixSorter extends Threshold
{
    public function id(): string
    {
        return 'matrix_sorter';
    }

    protected function measure(PlayerStats $stats): int
    {
        return $stats->tasksClassified;
    }

    protected function target(): int
    {
        return 20;
    }
}
