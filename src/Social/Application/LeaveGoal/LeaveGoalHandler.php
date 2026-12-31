<?php

declare(strict_types=1);

namespace App\Social\Application\LeaveGoal;

use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Social\Domain\SharedGoalRepository;
use Symfony\Component\Uid\Ulid;

final readonly class LeaveGoalHandler
{
    public function __construct(
        private SharedGoalRepository $goals,
        private CurrentUser $currentUser,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
    ) {
    }

    public function __invoke(Ulid $id): void
    {
        $me = $this->currentUser->get();
        $this->atomicChange->apply(function () use ($me, $id): void {
            $goal = $this->goals->lockedGet($me, $id);
            $goal->leave($me);
            if ($goal->isEmpty()) {
                $this->goals->remove($goal);
            }
            $this->transaction->commit();
        });
    }
}
