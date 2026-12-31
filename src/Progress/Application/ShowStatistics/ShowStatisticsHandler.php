<?php

declare(strict_types=1);

namespace App\Progress\Application\ShowStatistics;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Shared\Domain\Day;

final readonly class ShowStatisticsHandler
{
    public const int DAYS = 30;

    public function __construct(
        private StatisticsQueries $statistics,
        private TaskQueries $tasks,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
        private Today $today,
    ) {
    }

    public function __invoke(): StatisticsView
    {
        $user = $this->currentUser->get();
        $zone = $user->zone();
        $today = $this->today->date();
        $first = $today->modify(\sprintf('-%d days', self::DAYS - 1));
        $monday = $today->modify(\sprintf('-%d days', (int) $today->format('N') - 1));
        $recent = new RecentCompletions($this->tasks->completedBetween(Day::startOf($first, $zone), Day::startOf($today->modify('+1 day'), $zone)), $zone);
        $player = $this->players->of($user);

        return new StatisticsView(
            (string) Day::format($today),
            new TotalsView(
                $this->statistics->countCompleted(),
                $this->statistics->countCompleted(Day::startOf($monday, $zone)),
                $this->statistics->countCompleted(Day::startOf($today->modify('first day of this month'), $zone)),
                $this->statistics->countOpen(),
                $this->statistics->countOverdue($today),
            ),
            $player->streakOn($today),
            $player->streak()->best,
            $recent->perDay($first, $today),
            $recent->byQuadrant(),
            $recent->byProject(),
            $recent->onTime(),
        );
    }
}
