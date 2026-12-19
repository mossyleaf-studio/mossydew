<?php

declare(strict_types=1);

namespace App\Application\Planning\ReopenTask;

use App\Application\AtomicChange;
use App\Application\Identity\CurrentUser;
use App\Application\Planning\Injust\InjustJournal;
use App\Application\Planning\TaskView;
use App\Application\Planning\Today;
use App\Application\Transaction;
use App\Domain\Gamification\Greenhouse\GreenhouseRepository;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Gamification\Reward;
use App\Domain\Planning\Injust\InjustEventType;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskRepository;
use App\Domain\Social\SharedGoalRepository;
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
        private InjustJournal $injust,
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
            $this->injust->record($task, InjustEventType::Reopened);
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
