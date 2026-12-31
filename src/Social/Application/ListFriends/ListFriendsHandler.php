<?php

declare(strict_types=1);

namespace App\Social\Application\ListFriends;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Social\Application\FriendCard;
use App\Social\Application\GoalView;
use App\Social\Domain\Friendship;
use App\Social\Domain\FriendshipRepository;
use App\Social\Domain\SharedGoal;
use App\Social\Domain\SharedGoalRepository;

final readonly class ListFriendsHandler
{
    public function __construct(
        private FriendshipRepository $friendships,
        private CurrentUser $currentUser,
        private FriendCard $card,
        private SharedGoalRepository $goals,
        private Today $today,
    ) {
    }

    public function __invoke(): FriendsView
    {
        $me = $this->currentUser->get();

        $today = $this->today->date();

        return new FriendsView(
            array_map(fn (Friendship $friendship) => ($this->card)($friendship, $me), $this->friendships->of($me)),
            array_map(static fn (SharedGoal $goal): GoalView => GoalView::of($goal, $me, $today), $this->goals->of($me)),
        );
    }
}
