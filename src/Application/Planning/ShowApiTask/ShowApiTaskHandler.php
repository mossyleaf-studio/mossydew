<?php

declare(strict_types=1);

namespace App\Application\Planning\ShowApiTask;

use App\Application\Identity\CallingApp;
use App\Application\Planning\Api\ApiTaskView;
use App\Domain\Planning\TaskRepository;
use Symfony\Component\Uid\Ulid;

final readonly class ShowApiTaskHandler
{
    public function __construct(
        private TaskRepository $tasks,
        private CallingApp $app,
    ) {
    }

    public function __invoke(Ulid $id): ApiTaskView
    {
        return ApiTaskView::of($this->tasks->get($id), $this->app->externalIdPrefix());
    }
}
