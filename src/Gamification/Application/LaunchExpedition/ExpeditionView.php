<?php

declare(strict_types=1);

namespace App\Gamification\Application\LaunchExpedition;

use App\Gamification\Application\SpeciesView;

final readonly class ExpeditionView
{
    public function __construct(
        public SpeciesView $species,
        public int $nextCost,
    ) {
    }
}
