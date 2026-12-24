<?php

declare(strict_types=1);

namespace App\Application\Planning\Api;

use App\Domain\Planning\Task;
use App\Domain\Shared\Day;

final readonly class ApiTaskView
{
    private function __construct(
        public string $id,
        public string $title,
        public ?string $notes,
        public ?string $projectId,
        public ?string $parentId,
        public ?string $plannedOn,
        public ?string $dueOn,
        public bool $done,
        public ?string $completedAt,
        public string $createdAt,
        public string $updatedAt,
        public ?string $externalId,
        public ?string $externalRevision,
    ) {
    }

    public static function of(Task $task, string $externalIdPrefix): self
    {
        $externalId = ExternalId::ofCaller($task->externalId(), $externalIdPrefix);

        return new self(
            (string) $task->id(),
            $task->title(),
            $task->notes(),
            null === $task->project() ? null : (string) $task->project()->id(),
            null === $task->parent() ? null : (string) $task->parent()->id(),
            Day::format($task->plannedOn()),
            Day::format($task->dueOn()),
            $task->isDone(),
            $task->completedAt()?->format(\DATE_ATOM),
            $task->createdAt()->format(\DATE_ATOM),
            $task->updatedAt()->format(\DATE_ATOM),
            $externalId,
            null === $externalId ? null : $task->externalRevision(),
        );
    }
}
