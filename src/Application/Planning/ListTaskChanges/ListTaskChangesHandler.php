<?php

declare(strict_types=1);

namespace App\Application\Planning\ListTaskChanges;

use App\Application\Identity\CallingApp;
use App\Application\Planning\Api\ApiTaskView;
use App\Application\Planning\Api\ExternalId;
use App\Application\Planning\TaskQueries;
use App\Domain\Planning\Task;
use App\Domain\Planning\TaskTombstone;
use App\Domain\Planning\TaskTombstoneRepository;
use Psr\Clock\ClockInterface;

final readonly class ListTaskChangesHandler
{
    private const string OVERLAP = '-10 seconds';

    public function __construct(
        private TaskQueries $tasks,
        private TaskTombstoneRepository $tombstones,
        private CallingApp $app,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(?\DateTimeImmutable $since): TaskChanges
    {
        $cursor = $this->clock->now()->modify(self::OVERLAP);
        $prefix = $this->app->externalIdPrefix();
        $since = $since?->setTimezone(new \DateTimeZone(date_default_timezone_get()));

        return new TaskChanges(
            array_map(static fn (Task $task): ApiTaskView => ApiTaskView::of($task, $prefix), $this->tasks->changedSince($since)),
            null === $since ? [] : array_map(
                static fn (TaskTombstone $deleted): DeletedTask => new DeletedTask(
                    (string) $deleted->taskId(),
                    ExternalId::ofCaller($deleted->externalId(), $prefix),
                    $deleted->deletedAt()->format(\DATE_ATOM),
                    $deleted->completedAt()?->format(\DATE_ATOM),
                ),
                $this->tombstones->since($since),
            ),
            $cursor->format(\DATE_ATOM),
        );
    }
}
