<?php

declare(strict_types=1);

namespace App\Application\Planning\ListApiTasks;

use App\Application\Identity\CallingApp;
use App\Application\Planning\Api\ApiTaskView;
use App\Application\Planning\TaskQueries;
use App\Domain\Planning\ProjectRepository;
use App\Domain\Planning\Task;

final readonly class ListApiTasksHandler
{
    public function __construct(
        private TaskQueries $tasks,
        private ProjectRepository $projects,
        private CallingApp $app,
    ) {
    }

    /**
     * @return list<ApiTaskView>
     */
    public function __invoke(ListApiTasks $query): array
    {
        $prefix = $this->app->externalIdPrefix();
        $tasks = $this->tasks->matching(
            null === $query->projectId ? null : $this->projects->get($query->projectId),
            null === $query->state ? null : TaskState::Done === $query->state,
            null === $query->externalId ? null : $prefix.$query->externalId,
        );

        return array_map(static fn (Task $task): ApiTaskView => ApiTaskView::of($task, $prefix), $tasks);
    }
}
