<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class SubtaskCannotHaveSubtasks extends InvalidTask
{
    public function __construct(string $title)
    {
        parent::__construct('task.subtask_cannot_have_subtasks', ['title' => $title]);
    }
}
