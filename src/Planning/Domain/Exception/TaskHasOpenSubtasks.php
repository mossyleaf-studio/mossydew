<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class TaskHasOpenSubtasks extends InvalidTask
{
    public function __construct(string $title)
    {
        parent::__construct('task.open_subtasks', ['title' => $title]);
    }
}
