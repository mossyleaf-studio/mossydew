<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class TaskNotDone extends InvalidTask
{
    public function __construct(string $title)
    {
        parent::__construct('task.not_done', ['title' => $title]);
    }
}
