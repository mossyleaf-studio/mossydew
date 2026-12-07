<?php

declare(strict_types=1);

namespace App\Domain\Planning;

final readonly class NextSuggestion
{
    public function __construct(
        public Task $task,
        public NextReason $reason,
        public ?\DateTimeImmutable $dueOn,
    ) {
    }
}
