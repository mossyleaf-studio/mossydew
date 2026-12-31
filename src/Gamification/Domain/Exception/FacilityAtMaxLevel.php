<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Exception;

use App\Gamification\Domain\Greenhouse\Facility;

final class FacilityAtMaxLevel extends InvalidGameAction
{
    public function __construct(Facility $facility)
    {
        parent::__construct('game.facility_at_max_level', ['facility' => $facility->value]);
    }
}
