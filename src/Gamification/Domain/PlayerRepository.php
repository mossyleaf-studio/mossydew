<?php

declare(strict_types=1);

namespace App\Gamification\Domain;

use App\Identity\Domain\User;

interface PlayerRepository
{
    public function add(Player $player): void;

    public function of(User $owner): Player;

    public function lockedOf(User $owner): Player;
}
