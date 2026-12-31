<?php

declare(strict_types=1);

namespace App\Planning\Application\ShowApiTask;

use App\Identity\Application\CallingApp;
use App\Planning\Application\Api\ApiTaskView;
use App\Planning\Domain\TaskRepository;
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
