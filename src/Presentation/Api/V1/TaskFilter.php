<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Planning\ListApiTasks\TaskState;
use App\Domain\Shared\PlainText;
use Symfony\Component\Uid\Ulid;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class TaskFilter
{
    public function __construct(
        public ?Ulid $project = null,
        public ?TaskState $state = null,
        #[Assert\Regex(PlainText::ACCEPTED, message: 'id.invalid')]
        public ?string $externalId = null,
    ) {
    }
}
