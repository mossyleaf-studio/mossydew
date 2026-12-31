<?php

declare(strict_types=1);

namespace App\Planning\Application\EstimateTask;

use Symfony\Component\Uid\Ulid;

final readonly class EstimateTask
{
    public function __construct(
        public Ulid $id,
        public ?int $minutes,
    ) {
    }
}
