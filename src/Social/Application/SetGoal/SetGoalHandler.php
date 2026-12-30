<?php

declare(strict_types=1);

namespace App\Social\Application\SetGoal;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Shared\Application\Transaction;
use App\Social\Application\GoalView;
use App\Social\Domain\FriendshipRepository;
use App\Social\Domain\SharedGoal;
use App\Social\Domain\SharedGoalRepository;
use Symfony\Component\Uid\Ulid;

final readonly class SetGoalHandler
{
    public function __construct(
        private SharedGoalRepository $goals,
        private FriendshipRepository $friendships,
        private CurrentUser $currentUser,
        private Today $today,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(SetGoal $command): GoalView
    {
        $me = $this->currentUser->get();
        $ids = array_values(array_unique(array_map(static fn (Ulid $id): string => (string) $id, $command->friendIds)));
        $friends = array_map(fn (string $id) => $this->friendships->with($me, Ulid::fromString($id))->friendOf($me), $ids);
        $goal = SharedGoal::set($me, $command->title, $command->target, $command->endsOn, $friends, $this->today->now());
        $this->goals->add($goal);
        $this->transaction->commit();

        return GoalView::of($goal, $me, $this->today->date());
    }
}
