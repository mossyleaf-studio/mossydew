<?php

declare(strict_types=1);

namespace App\Application\Planning\ListApiTasks;

use Symfony\Component\Uid\Ulid;

final readonly class ListApiTasks
{
    public function __construct(
        public ?Ulid $projectId = null,
        public ?TaskState $state = null,
        public ?string $externalId = null,
    ) {
    }
}
