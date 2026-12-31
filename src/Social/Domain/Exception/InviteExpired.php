<?php

declare(strict_types=1);

namespace App\Social\Domain\Exception;

final class InviteExpired extends InvalidFriendship
{
    public function __construct()
    {
        parent::__construct('friend.invite_expired');
    }
}
