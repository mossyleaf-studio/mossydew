<?php

declare(strict_types=1);

namespace App\Planning\Application\ReorderQuadrant;

use App\Planning\Domain\Quadrant;
use Symfony\Component\Uid\Ulid;

final readonly class ReorderQuadrant
{
    /**
     * @param list<Ulid> $taskIds
     */
    public function __construct(
        public Quadrant $quadrant,
        public array $taskIds,
        public bool $withSubtasks = false,
    ) {
    }
}
