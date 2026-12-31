<?php

declare(strict_types=1);

namespace App\Planning\Application\ShowTask;

use App\Planning\Application\TaskView;
use App\Planning\Domain\TaskRepository;
use Symfony\Component\Uid\Ulid;

final readonly class ShowTaskHandler
{
    public function __construct(private TaskRepository $tasks)
    {
    }

    public function __invoke(Ulid $id): TaskView
    {
        return TaskView::of($this->tasks->get($id));
    }
}
