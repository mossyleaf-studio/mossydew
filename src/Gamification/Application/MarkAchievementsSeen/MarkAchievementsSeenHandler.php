<?php

declare(strict_types=1);

namespace App\Gamification\Application\MarkAchievementsSeen;

use App\Gamification\Domain\Achievement\UnlockedAchievementRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\Transaction;
use Psr\Clock\ClockInterface;

final readonly class MarkAchievementsSeenHandler
{
    public function __construct(
        private CurrentUser $currentUser,
        private UnlockedAchievementRepository $achievements,
        private Transaction $transaction,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(): void
    {
        foreach ($this->achievements->of($this->currentUser->get()) as $achievement) {
            $achievement->markSeen($this->clock->now());
        }
        $this->transaction->commit();
    }
}
