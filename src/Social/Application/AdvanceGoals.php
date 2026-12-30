<?php

declare(strict_types=1);

namespace App\Social\Application;

use App\Gamification\Application\CollectSpecies;
use App\Gamification\Domain\Greenhouse\DewGain;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Identity\Domain\User;
use App\Shared\Application\Transaction;
use App\Social\Domain\SharedGoalRepository;
use Psr\Clock\ClockInterface;

final readonly class AdvanceGoals
{
    public function __construct(
        private SharedGoalRepository $goals,
        private GreenhouseRepository $greenhouses,
        private CollectSpecies $collectSpecies,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    /**
     * @return list<string>
     */
    public function __invoke(User $user, int $tasks): array
    {
        if ($tasks < 1) {
            return [];
        }
        $now = $this->clock->now();
        $reached = [];
        foreach ($this->goals->lockedOpenOf($user) as $goal) {
            if (!$goal->contribute($user, $tasks, $user->today($now), $now)) {
                continue;
            }
            $reached[] = $goal->title();
            $this->transaction->commit();
            foreach ($goal->members() as $member) {
                $greenhouse = $this->greenhouses->lockedOf($member->user());
                ($this->collectSpecies)($member->user(), 1);
                $greenhouse->receive(new DewGain($goal->target()));
                $this->transaction->commit();
            }
        }

        return $reached;
    }
}
