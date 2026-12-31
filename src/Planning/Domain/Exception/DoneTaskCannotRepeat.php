<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class DoneTaskCannotRepeat extends InvalidTask
{
    public function __construct(string $title)
    {
        parent::__construct('task.done_cannot_repeat', ['title' => $title]);
    }
}
