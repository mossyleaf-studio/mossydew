<?php

declare(strict_types=1);

namespace App\Application\Planning\ListTodayTasks;

use App\Application\Planning\TaskView;
use App\Domain\Planning\NextSuggestion;
use App\Domain\Shared\Day;

final readonly class NextView
{
    private function __construct(
        public TaskView $task,
        public string $reason,
        public ?string $dueOn,
    ) {
    }

    public static function of(NextSuggestion $suggestion): self
    {
        return new self(TaskView::of($suggestion->task), $suggestion->reason->value, Day::format($suggestion->dueOn));
    }
}
