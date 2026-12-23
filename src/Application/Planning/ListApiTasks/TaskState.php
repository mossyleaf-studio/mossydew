<?php

declare(strict_types=1);

namespace App\Application\Planning\ListApiTasks;

enum TaskState: string
{
    case Open = 'open';
    case Done = 'done';
}
