<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Greenhouse\Greenhouse;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Player;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\NewMembers;
use App\Identity\Domain\User;

final readonly class StartGameOnJoining implements NewMembers
{
    public function __construct(
        private PlayerRepository $players,
        private GreenhouseRepository $greenhouses,
    ) {
    }

    public function joined(User $user): void
    {
        $this->players->add(Player::start($user));
        $this->greenhouses->add(Greenhouse::open($user));
    }
}
