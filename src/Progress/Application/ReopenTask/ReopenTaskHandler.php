<?php

declare(strict_types=1);

namespace App\Progress\Application\ReopenTask;

use App\Gamification\Application\TakeBackRewards;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Social\Application\WithdrawFromGoals;
use Symfony\Component\Uid\Ulid;

final readonly class ReopenTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
        private Transaction $transaction,
        private AtomicChange $atomicChange,
        private WithdrawFromGoals $withdrawFromGoals,
        private TakeBackRewards $takeBackRewards,
    ) {
    }

    public function __invoke(Ulid $id): TaskView
    {
        $user = $this->currentUser->get();
        $task = $this->atomicChange->apply(function () use ($id, $user): Task {
            $player = $this->players->lockedOf($user);
            $task = $this->tasks->get($id);
            $rewarded = array_values(array_filter($task->reopen(), static fn (Task $reopened): bool => null !== $reopened->rewardXp()));
            ($this->withdrawFromGoals)($user, \count($rewarded));
            ($this->takeBackRewards)($player, $rewarded);
            $this->transaction->commit();

            return $task;
        });

        return TaskView::of($task);
    }
}
