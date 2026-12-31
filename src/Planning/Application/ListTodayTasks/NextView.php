<?php

declare(strict_types=1);

namespace App\Planning\Application\ListTodayTasks;

use App\Planning\Application\TaskView;
use App\Planning\Domain\NextSuggestion;
use App\Shared\Domain\Day;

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
