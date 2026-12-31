<?php

declare(strict_types=1);

namespace App\Social\Application;

use App\Identity\Application\Today;
use App\Identity\Domain\User;
use App\Social\Domain\SharedGoalRepository;

final readonly class WithdrawFromGoals
{
    public function __construct(
        private SharedGoalRepository $goals,
        private Today $today,
    ) {
    }

    public function __invoke(User $user, int $tasks): void
    {
        if ($tasks < 1) {
            return;
        }
        foreach ($this->goals->lockedOpenOf($user) as $goal) {
            $goal->withdraw($user, $tasks, $this->today->date());
        }
    }
}
