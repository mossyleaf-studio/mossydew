<?php

declare(strict_types=1);

namespace App\Social\Domain;

interface FriendInviteRepository
{
    public function add(FriendInvite $invite): void;

    public function withSecret(string $secret): FriendInvite;

    public function lockedWithSecret(string $secret): FriendInvite;
}
