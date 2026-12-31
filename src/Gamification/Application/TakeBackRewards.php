<?php

declare(strict_types=1);

namespace App\Gamification\Application;

use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Player;
use App\Gamification\Domain\Reward;
use App\Planning\Domain\Task;

final readonly class TakeBackRewards
{
    public function __construct(private GreenhouseRepository $greenhouses)
    {
    }

    /**
     * @param list<Task> $reopened
     */
    public function __invoke(Player $player, array $reopened): void
    {
        if ([] === $reopened) {
            return;
        }
        $xp = 0;
        $dew = 0;
        foreach ($reopened as $task) {
            $xp += $task->rewardXp() ?? 0;
            $dew += $task->rewardDew() ?? 0;
            $task->forfeitReward();
        }
        $player->forfeit(new Reward($xp));
        $this->greenhouses->lockedOf($player->owner())->giveBack($dew);
    }
}
