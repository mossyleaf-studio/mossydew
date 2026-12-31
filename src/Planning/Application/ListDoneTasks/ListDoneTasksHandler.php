<?php

declare(strict_types=1);

namespace App\Planning\Application\ListDoneTasks;

use App\Identity\Application\CurrentUser;
use App\Identity\Application\Today;
use App\Planning\Application\TaskQueries;
use App\Planning\Application\TaskView;
use App\Shared\Domain\Day;

final readonly class ListDoneTasksHandler
{
    public const int DAYS = 30;

    public function __construct(
        private TaskQueries $tasks,
        private Today $today,
        private CurrentUser $currentUser,
    ) {
    }

    public function __invoke(?\DateTimeImmutable $before = null): DoneView
    {
        $zone = $this->currentUser->get()->zone();
        $until = null === $before ? $this->today->date()->modify('+1 day') : Day::accept($before);
        $from = $until->modify(\sprintf('-%d days', self::DAYS));

        $days = [];
        foreach ($this->tasks->completedBetween(Day::startOf($from, $zone), Day::startOf($until, $zone)) as $task) {
            $days[(string) Day::format(Day::at($task->completedAt() ?? $from, $zone))][] = TaskView::of($task);
        }
        $older = $this->tasks->lastCompletedBefore(Day::startOf($from, $zone))?->completedAt();

        return new DoneView(
            array_map(static fn (string $date, array $tasks): DoneDayView => new DoneDayView($date, $tasks), array_keys($days), array_values($days)),
            null === $older ? null : Day::format(Day::at($older, $zone)->modify('+1 day')),
        );
    }
}
