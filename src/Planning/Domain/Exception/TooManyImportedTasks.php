<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class TooManyImportedTasks extends InvalidTask
{
    public function __construct(int $limit)
    {
        parent::__construct('task.too_many_imported', ['limit' => $limit]);
    }
}
