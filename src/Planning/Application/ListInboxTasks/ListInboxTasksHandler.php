<?php

declare(strict_types=1);

namespace App\Planning\Application\ListInboxTasks;

use App\Planning\Application\TaskQueries;
use App\Planning\Application\TaskView;

final readonly class ListInboxTasksHandler
{
    public function __construct(private TaskQueries $tasks)
    {
    }

    /**
     * @return list<TaskView>
     */
    public function __invoke(): array
    {
        return TaskView::list($this->tasks->openWithoutProject());
    }
}
