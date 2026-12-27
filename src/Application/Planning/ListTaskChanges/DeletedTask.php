<?php

declare(strict_types=1);

namespace App\Application\Planning\ListTaskChanges;

final readonly class DeletedTask
{
    public function __construct(
        public string $id,
        public ?string $externalId,
        public string $deletedAt,
        public ?string $completedAt,
    ) {
    }
}
