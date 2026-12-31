<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Identity\Domain\ApiToken;
use App\Planning\Domain\Task;
use App\Shared\Domain\PlainText;
use Symfony\Component\Uid\Ulid;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class CreateTaskPayload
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
        #[Assert\Length(min: 1, max: ApiToken::MAX_EXTERNAL_ID_LENGTH, minMessage: 'id.invalid', maxMessage: 'id.invalid')]
        #[Assert\Regex(PlainText::ACCEPTED, message: 'id.invalid')]
        public ?string $externalId = null,
        #[Assert\Length(min: 1, max: Task::MAX_REVISION_LENGTH, minMessage: 'revision.invalid', maxMessage: 'revision.invalid')]
        #[Assert\Regex(PlainText::ACCEPTED, message: 'revision.invalid')]
        public ?string $externalRevision = null,
    ) {
    }
}
