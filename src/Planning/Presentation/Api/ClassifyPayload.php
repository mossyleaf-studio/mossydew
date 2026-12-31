<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Domain\Quadrant;

final readonly class ClassifyPayload
{
    public function __construct(
        public ?Quadrant $quadrant = null,
        public bool $withSubtasks = false,
    ) {
    }
}
