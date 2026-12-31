<?php

declare(strict_types=1);

namespace App\Planning\Application\ListApiTasks;

use App\Identity\Application\CallingApp;
use App\Planning\Application\Api\ApiTaskView;
use App\Planning\Application\TaskQueries;
use App\Planning\Domain\ProjectRepository;
use App\Planning\Domain\Task;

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
