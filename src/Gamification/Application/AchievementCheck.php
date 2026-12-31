<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Achievement\AchievementReferee;
use App\Gamification\Domain\Achievement\UnlockedAchievement;
use App\Gamification\Domain\Achievement\UnlockedAchievementRepository;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;

final readonly class AchievementCheck
{
    public function __construct(
        private CurrentUser $currentUser,
        private PlayerRepository $players,
        private PlayerStatsLedger $ledger,
        private AchievementReferee $referee,
        private UnlockedAchievementRepository $achievements,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(): void
    {
        $user = $this->currentUser->get();
        $this->atomicChange->apply(function () use ($user): void {
            $stats = $this->ledger->statsOf($this->players->lockedOf($user));
            $unlocked = array_map(static fn (UnlockedAchievement $achievement): string => $achievement->achievement(), $this->achievements->of($user));

            $newlyMet = $this->referee->newlyMet($stats, $unlocked);
            foreach ($newlyMet as $rule) {
                $this->achievements->add(UnlockedAchievement::unlock($user, $rule, $this->clock->now()));
            }
            if ([] !== $newlyMet) {
                $this->transaction->commit();
            }
        });
    }
}
