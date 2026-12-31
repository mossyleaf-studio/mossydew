<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Herbarium\Species;

final readonly class SpeciesView
{
    private function __construct(
        public string $slug,
        public string $rarity,
    ) {
    }

    public static function of(Species $species): self
    {
        return new self($species->slug, $species->rarity->value);
    }
}
