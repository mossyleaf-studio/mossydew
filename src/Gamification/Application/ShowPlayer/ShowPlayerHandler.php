<?php

declare(strict_types=1);

namespace App\Gamification\Application\ShowPlayer;

use App\Gamification\Application\PlayerView;
use App\Gamification\Domain\Achievement\UnlockedAchievement;
use App\Gamification\Domain\Achievement\UnlockedAchievementRepository;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Gamification\Domain\LevelCurve;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;

final readonly class ShowPlayerHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private PlayerRepository $players,
        private SpecimenRepository $specimens,
        private UnlockedAchievementRepository $achievements,
        private GreenhouseRepository $greenhouses,
        private Today $today,
    ) {
    }

    public function __invoke(): PlayerView
    {
        $user = $this->currentUser->get();
        $player = $this->players->of($user);
        $level = $player->level();
        $greenhouse = $this->greenhouses->of($user);
        $unseen = array_filter($this->achievements->of($user), static fn (UnlockedAchievement $achievement): bool => !$achievement->isSeen());

        return new PlayerView(
            $user->displayName(),
            $player->xp(),
            $level,
            LevelCurve::thresholdOf($level),
            LevelCurve::thresholdOf($level + 1),
            $player->streakOn($this->today->date()),
            $player->streak()->best,
            \count($this->specimens->of($user)),
            \count(SpeciesCatalog::all()),
            $greenhouse->dew(),
            array_values(array_map(static fn (UnlockedAchievement $achievement): string => $achievement->achievement(), $unseen)),
        );
    }
}
