<?php

declare(strict_types=1);

namespace App\Application\Planning\ShowTask;

use App\Application\Planning\TaskView;
use App\Domain\Planning\TaskRepository;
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
