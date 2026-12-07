<?php

declare(strict_types=1);

namespace App\Application\Planning\ListWidgetTasks;

use App\Domain\Planning\NextSuggestion;
use App\Domain\Shared\Day;

final readonly class WidgetNextView
{
    private function __construct(
        public string $id,
        public string $title,
        public ?string $parentTitle,
        public string $reason,
        public ?string $dueOn,
    ) {
    }

    public static function of(NextSuggestion $suggestion): self
    {
        return new self(
            (string) $suggestion->task->id(),
            $suggestion->task->title(),
            $suggestion->task->parent()?->title(),
            $suggestion->reason->value,
            Day::format($suggestion->dueOn),
        );
    }
}
