<?php

declare(strict_types=1);

namespace App\Gamification\Infrastructure;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Domain\User;
use App\Planning\Application\OwnerLock;

final readonly class PlayerRowLock implements OwnerLock
{
    public function __construct(private PlayerRepository $players)
    {
    }

    public function take(User $owner): void
    {
        $this->players->lockedOf($owner);
    }
}
