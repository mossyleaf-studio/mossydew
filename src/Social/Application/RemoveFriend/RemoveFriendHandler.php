<?php

declare(strict_types=1);

namespace App\Social\Application\RemoveFriend;

use App\Identity\Application\CurrentUser;
use App\Shared\Application\Transaction;
use App\Social\Domain\FriendshipRepository;
use Symfony\Component\Uid\Ulid;

final readonly class RemoveFriendHandler
{
    public function __construct(
        private FriendshipRepository $friendships,
        private CurrentUser $currentUser,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(Ulid $friendId): void
    {
        $this->friendships->remove($this->friendships->with($this->currentUser->get(), $friendId));
        $this->transaction->commit();
    }
}
