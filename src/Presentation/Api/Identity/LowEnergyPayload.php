<?php

declare(strict_types=1);

namespace App\Presentation\Api\Identity;

final readonly class LowEnergyPayload
{
    public function __construct(
        public bool $on = false,
    ) {
    }
}
