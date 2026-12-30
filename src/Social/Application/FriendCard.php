<?php

declare(strict_types=1);

namespace App\Social\Application;

use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Domain\User;
use App\Social\Domain\Friendship;
use Psr\Clock\ClockInterface;

final readonly class FriendCard
{
    public function __construct(
        private PlayerRepository $players,
        private SpecimenRepository $specimens,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(Friendship $friendship, User $me): FriendView
    {
        $friend = $friendship->friendOf($me);
        $player = $this->players->of($friend);

        return new FriendView(
            (string) $friend->id(),
            $friend->displayName(),
            $player->level(),
            $player->xp(),
            $player->streakOn($friend->today($this->clock->now())),
            $player->streak()->best,
            \count($this->specimens->of($friend)),
            $friendship->since()->format(\DATE_ATOM),
        );
    }
}
