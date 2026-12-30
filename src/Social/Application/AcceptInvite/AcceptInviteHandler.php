<?php

declare(strict_types=1);

namespace App\Social\Application\AcceptInvite;

use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\CurrentUser;
use App\Shared\Application\AtomicChange;
use App\Shared\Application\Transaction;
use App\Social\Application\FriendCard;
use App\Social\Application\FriendView;
use App\Social\Domain\Exception\AlreadyFriends;
use App\Social\Domain\FriendInviteRepository;
use App\Social\Domain\Friendship;
use App\Social\Domain\FriendshipRepository;
use Psr\Clock\ClockInterface;

final readonly class AcceptInviteHandler
{
    public function __construct(
        private FriendInviteRepository $invites,
        private FriendshipRepository $friendships,
        private PlayerRepository $players,
        private CurrentUser $currentUser,
        private ClockInterface $clock,
        private AtomicChange $atomicChange,
        private Transaction $transaction,
        private FriendCard $card,
    ) {
    }

    public function __invoke(string $token): FriendView
    {
        $me = $this->currentUser->get();
        $now = $this->clock->now();
        $friendship = $this->atomicChange->apply(function () use ($token, $me, $now): Friendship {
            $invite = $this->invites->lockedWithSecret($token);
            $invite->check($me, $now);
            foreach (Friendship::ordered($me, $invite->inviter()) as $user) {
                $this->players->lockedOf($user);
            }
            if (null !== $this->friendships->between($me, $invite->inviter())) {
                throw new AlreadyFriends($invite->inviter()->displayName());
            }
            $invite->accept($me, $now);
            $friendship = Friendship::between($me, $invite->inviter(), $now);
            $this->friendships->add($friendship);
            $this->transaction->commit();

            return $friendship;
        });

        return ($this->card)($friendship, $me);
    }
}
