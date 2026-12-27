<?php

declare(strict_types=1);

namespace App\Presentation\Api\Gamification;

final readonly class UpgradePayload
{
    public function __construct(
        public mixed $level = null,
    ) {
    }
}
