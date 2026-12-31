<?php

declare(strict_types=1);

namespace App\Social\Domain\Exception;

final class InviteAlreadyUsed extends InvalidFriendship
{
    public function __construct()
    {
        parent::__construct('friend.invite_used');
    }
}
