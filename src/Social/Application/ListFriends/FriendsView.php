<?php

declare(strict_types=1);

namespace App\Social\Application\ListFriends;

use App\Social\Application\FriendView;
use App\Social\Application\GoalView;

final readonly class FriendsView
{
    /**
     * @param list<FriendView> $friends
     * @param list<GoalView>   $goals
     */
    public function __construct(
        public array $friends,
        public array $goals,
    ) {
    }
}
