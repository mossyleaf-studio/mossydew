<?php

declare(strict_types=1);

namespace App\Application\Planning\PatchTask;

use Symfony\Component\Uid\Ulid;

final readonly class PatchTask
{
    /**
     * @param list<string> $sent
     */
    public function __construct(
        public Ulid $id,
        public array $sent,
        public ?string $title = null,
        public ?string $notes = null,
        public ?Ulid $projectId = null,
        public ?\DateTimeImmutable $plannedOn = null,
        public ?\DateTimeImmutable $dueOn = null,
        public ?string $externalRevision = null,
    ) {
    }

    public function sends(string $field): bool
    {
        return \in_array($field, $this->sent, true);
    }
}
