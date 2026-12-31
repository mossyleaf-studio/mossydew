<?php

declare(strict_types=1);

namespace App\Social\Application\ShowInvite;

final readonly class InvitationView
{
    public function __construct(
        public string $inviter,
        public string $expiresAt,
    ) {
    }
}
