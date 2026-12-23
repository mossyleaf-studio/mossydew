<?php

declare(strict_types=1);

namespace App\Application\Planning\ListTaskChanges;

use App\Application\Planning\Api\ApiTaskView;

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
