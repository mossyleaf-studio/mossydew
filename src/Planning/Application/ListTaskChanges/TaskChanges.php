<?php

declare(strict_types=1);

namespace App\Planning\Application\ListTaskChanges;

use App\Planning\Application\Api\ApiTaskView;

final readonly class TaskChanges
{
    /**
     * @param list<ApiTaskView> $changed
     * @param list<DeletedTask> $deleted
     */
    public function __construct(
        public array $changed,
        public array $deleted,
        public string $cursor,
    ) {
    }
}
