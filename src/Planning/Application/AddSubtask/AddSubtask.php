<?php

declare(strict_types=1);

namespace App\Planning\Application\AddSubtask;

use Symfony\Component\Uid\Ulid;

final readonly class AddSubtask
{
    public function __construct(
        public Ulid $parentId,
        public string $title,
    ) {
    }
}
