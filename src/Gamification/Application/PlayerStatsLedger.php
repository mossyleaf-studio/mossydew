<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Achievement\PlayerStats;
use App\Gamification\Domain\Player;

interface PlayerStatsLedger
{
    public function statsOf(Player $player): PlayerStats;
}
