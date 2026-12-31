<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Domain\Task;
use Symfony\Component\Uid\Ulid;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class EditTaskPayload
{
    public function __construct(
        #[Assert\NotBlank(message: 'title.required')]
        #[Assert\Length(max: Task::MAX_TITLE_LENGTH, maxMessage: 'title.too_long')]
        public string $title = '',
        #[Assert\Length(max: Task::MAX_NOTES_LENGTH, maxMessage: 'text.too_long')]
        public ?string $notes = null,
        public ?Ulid $projectId = null,
        #[Assert\Date(message: 'date.invalid')]
        public ?string $plannedOn = null,
        #[Assert\Date(message: 'date.invalid')]
        public ?string $dueOn = null,
    ) {
    }
}
