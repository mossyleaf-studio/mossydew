<?php

declare(strict_types=1);

namespace App\Planning\Application\ListSubtasks;

use App\Planning\Application\TaskView;
use App\Planning\Domain\TaskRepository;
use Symfony\Component\Uid\Ulid;

final readonly class ListSubtasksHandler
{
    public function __construct(private TaskRepository $tasks)
    {
    }

    /**
     * @return list<TaskView>
     */
    public function __invoke(Ulid $parentId): array
    {
        return TaskView::list($this->tasks->get($parentId)->subtasks());
    }
}
