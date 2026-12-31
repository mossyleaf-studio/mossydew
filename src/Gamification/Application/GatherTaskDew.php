<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Greenhouse\DewGain;
use App\Gamification\Domain\Greenhouse\DewPolicy;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Identity\Domain\User;
use App\Planning\Domain\Task;

final readonly class GatherTaskDew
{
    public function __construct(
        private GreenhouseRepository $greenhouses,
        private DewPolicy $policy,
    ) {
    }

    /**
     * @param list<Task> $rewarded
     */
    public function __invoke(User $owner, array $rewarded): ?DewGain
    {
        if ([] === $rewarded) {
            return null;
        }
        $greenhouse = $this->greenhouses->lockedOf($owner);
        $gain = new DewGain(0);
        foreach ($rewarded as $task) {
            $dew = $this->policy->dewFor($task, $greenhouse);
            $task->creditDew($dew->amount);
            $gain = $gain->plus($dew);
        }
        $greenhouse->receive($gain);

        return $gain;
    }
}
