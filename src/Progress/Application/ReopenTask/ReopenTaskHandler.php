<?php

declare(strict_types=1);

namespace App\Progress\Application\ReopenTask;

use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\PlayerRepository;
use App\Gamification\Domain\Reward;
use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Social\Domain\SharedGoalRepository;
use Symfony\Component\Uid\Ulid;

final readonly class ReopenTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private PlayerRepository $players,
        private GreenhouseRepository $greenhouses,
        private SharedGoalRepository $goals,
        private CurrentUser $currentUser,
        private Today $today,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
    ) {
    }

    public function __invoke(Ulid $id): TaskView
    {
        $user = $this->currentUser->get();
        $task = $this->atomicChange->apply(function () use ($id, $user): Task {
            $player = $this->players->lockedOf($user);
            $task = $this->tasks->get($id);
            $xp = 0;
            $dew = 0;
            $forfeited = 0;
            foreach ($task->reopen() as $reopened) {
                $earned = $reopened->rewardXp();
                if (null === $earned) {
                    continue;
                }
                $xp += $earned;
                $dew += $reopened->rewardDew() ?? 0;
                ++$forfeited;
                $reopened->forfeitReward();
            }
            if ($forfeited > 0) {
                $player->forfeit(new Reward($xp));
                foreach ($this->goals->lockedOpenOf($user) as $goal) {
                    $goal->withdraw($user, $forfeited, $this->today->date());
                }
                $this->greenhouses->lockedOf($user)->giveBack($dew);
            }
            $this->transaction->commit();

            return $task;
        });

        return TaskView::of($task);
    }
}
