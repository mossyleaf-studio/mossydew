<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class TaskNotOpen extends InvalidTask
{
    public function __construct(string $title)
    {
        parent::__construct('task.not_open', ['title' => $title]);
    }
}
