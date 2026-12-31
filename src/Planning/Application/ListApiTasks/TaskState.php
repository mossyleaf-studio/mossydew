<?php

declare(strict_types=1);

namespace App\Planning\Application\ListApiTasks;

enum TaskState: string
{
    case Open = 'open';
    case Done = 'done';
}
