<?php

declare(strict_types=1);

namespace App\Social\Application\CreateInvite;

final readonly class InviteView
{
    public function __construct(
        public string $token,
        public string $expiresAt,
    ) {
    }
}
