<?php

declare(strict_types=1);

namespace App\Planning\Application;

use App\Identity\Application\Today;
use App\Planning\Domain\Task;
use App\Planning\Domain\TaskRepository;
use Symfony\Component\Uid\Ulid;

final readonly class CompleteAndRepeat
{
    public function __construct(
        private TaskRepository $tasks,
        private Today $today,
        private ContinueSeries $continueSeries,
    ) {
    }

    /**
     * @return list<Task>
     */
    public function __invoke(Ulid $id): array
    {
        $completed = $this->tasks->get($id)->complete($this->today->now());
        foreach ($completed as $done) {
            ($this->continueSeries)($done);
        }

        return $completed;
    }
}
