<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Planning\ListApiTasks\TaskState;
use Symfony\Component\Uid\Ulid;

final readonly class TaskFilter
{
    public function __construct(
        public ?Ulid $project = null,
        public ?TaskState $state = null,
        public ?string $externalId = null,
    ) {
    }
}
