<?php

declare(strict_types=1);

namespace App\Gamification\Application\ShowGreenhouse;

use App\Gamification\Domain\Greenhouse\DewGain;
use App\Planning\Domain\Quadrant;

final readonly class TaskDewView
{
    private function __construct(
        public ?string $quadrant,
        public int $base,
        public int $watering,
        public int $mist,
        public int $amount,
    ) {
    }

    public static function of(?Quadrant $quadrant, DewGain $gain): self
    {
        return new self($quadrant?->value, $gain->base, $gain->watering, $gain->mist, $gain->amount);
    }
}
