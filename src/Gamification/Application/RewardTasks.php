<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Player;
use App\Gamification\Domain\RewardPolicy;
use App\Identity\Application\Today;
use App\Planning\Domain\Task;

final readonly class RewardTasks
{
    public function __construct(
        private RewardPolicy $policy,
        private Today $today,
    ) {
    }

    /**
     * @param list<Task> $completed
     */
    public function __invoke(Player $player, array $completed): TaskRewards
    {
        $today = $this->today->date();
        $total = null;
        $rewarded = [];
        foreach ($completed as $task) {
            if (!$task->claimReward($this->today->now())) {
                continue;
            }
            $rewarded[] = $task;
            $player->recordActivity($today);
            $earned = $this->policy->rewardFor($task, $today, $player->streak()->current);
            $task->creditXp($earned->xp);
            $total = null === $total ? $earned : $total->plus($earned);
        }
        $levelBefore = $player->highestLevel();
        $leveledUpTo = null === $total ? null : $player->earn($total);

        return new TaskRewards($rewarded, $total, $leveledUpTo, $player->highestLevel() - $levelBefore);
    }
}
