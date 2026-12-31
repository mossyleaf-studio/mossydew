<?php

declare(strict_types=1);

namespace App\Social\Application\ShowInvite;

use App\Identity\Application\CurrentUser;
use App\Social\Domain\Exception\AlreadyFriends;
use App\Social\Domain\FriendInviteRepository;
use App\Social\Domain\FriendshipRepository;
use Psr\Clock\ClockInterface;

final readonly class ShowInviteHandler
{
    public function __construct(
        private FriendInviteRepository $invites,
        private FriendshipRepository $friendships,
        private CurrentUser $currentUser,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(string $token): InvitationView
    {
        $me = $this->currentUser->get();
        $invite = $this->invites->withSecret($token);
        $invite->check($me, $this->clock->now());
        if (null !== $this->friendships->between($me, $invite->inviter())) {
            throw new AlreadyFriends($invite->inviter()->displayName());
        }

        return new InvitationView($invite->inviter()->displayName(), $invite->expiresAt()->format(\DATE_ATOM));
    }
}
