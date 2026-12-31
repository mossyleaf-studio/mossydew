<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Greenhouse;

use App\Identity\Domain\User;

interface GreenhouseRepository
{
    public function add(Greenhouse $greenhouse): void;

    public function of(User $owner): Greenhouse;

    public function lockedOf(User $owner): Greenhouse;
}
