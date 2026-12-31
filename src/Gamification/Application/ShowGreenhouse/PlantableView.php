<?php

declare(strict_types=1);

namespace App\Gamification\Application\ShowGreenhouse;

use App\Gamification\Domain\Greenhouse\Pot;
use App\Gamification\Domain\Herbarium\Species;

final readonly class PlantableView
{
    private function __construct(
        public string $species,
        public string $rarity,
        public int $yield,
        public ?int $pot,
    ) {
    }

    public static function of(Species $species, ?Pot $pot): self
    {
        return new self($species->slug, $species->rarity->value, $species->rarity->dewYield(), $pot?->number());
    }
}
