<?php

declare(strict_types=1);

namespace App\Gamification\Application\ShowGreenhouse;

final readonly class ExpeditionOfferView
{
    public function __construct(
        public int $cost,
        public int $trips,
        public int $speciesLeft,
    ) {
    }
}
