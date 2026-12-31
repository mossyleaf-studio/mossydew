<?php

declare(strict_types=1);

namespace App\Mystery\Presentation\Api;

final readonly class AccusationPayload
{
    public function __construct(
        /** @var list<int> */
        public array $placements = [],
        public int $murderer = -1,
    ) {
    }
}
