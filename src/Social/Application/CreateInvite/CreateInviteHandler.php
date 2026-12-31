<?php

declare(strict_types=1);

namespace App\Social\Application\CreateInvite;

use App\Identity\Application\CurrentUser;
use App\Shared\Application\Transaction;
use App\Social\Domain\FriendInvite;
use App\Social\Domain\FriendInviteRepository;
use Psr\Clock\ClockInterface;
use Random\Randomizer;

final readonly class CreateInviteHandler
{
    public function __construct(
        private FriendInviteRepository $invites,
        private CurrentUser $currentUser,
        private Randomizer $randomizer,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(): InviteView
    {
        $secret = bin2hex($this->randomizer->getBytes(24));
        $invite = FriendInvite::send($this->currentUser->get(), $secret, $this->clock->now());
        $this->invites->add($invite);
        $this->transaction->commit();

        return new InviteView($secret, $invite->expiresAt()->format(\DATE_ATOM));
    }
}
