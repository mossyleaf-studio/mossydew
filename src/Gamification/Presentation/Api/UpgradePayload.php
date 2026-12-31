<?php

declare(strict_types=1);

namespace App\Gamification\Presentation\Api;

final readonly class UpgradePayload
{
    public function __construct(
        public mixed $level = null,
    ) {
    }
}
