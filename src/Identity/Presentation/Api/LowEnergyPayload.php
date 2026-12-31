<?php

declare(strict_types=1);

namespace App\Identity\Presentation\Api;

final readonly class LowEnergyPayload
{
    public function __construct(
        public bool $on = false,
    ) {
    }
}
