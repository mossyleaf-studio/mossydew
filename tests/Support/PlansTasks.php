<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Planning\Application\AddSubtask\AddSubtask;
use App\Planning\Application\AddSubtask\AddSubtaskHandler;
use App\Planning\Application\CreateProject\CreateProject;
use App\Planning\Application\CreateProject\CreateProjectHandler;
use App\Planning\Application\CreateTask\CreateTask;
use App\Planning\Application\CreateTask\CreateTaskHandler;
use App\Planning\Application\ProjectView;
use App\Planning\Application\TaskView;
use App\Planning\Domain\PlanShortcut;
use App\Planning\Domain\ProjectColor;
use App\Planning\Domain\Quadrant;
use App\Progress\Application\CompleteTask\CompleteTaskHandler;
use App\Progress\Application\CompleteTask\CompletionView;
use App\Shared\Domain\Day;
use Symfony\Component\Uid\Ulid;

trait PlansTasks
{
    protected static function createTask(
        string $title,
        PlanShortcut $plan = PlanShortcut::None,
        ?string $planDate = null,
        ?string $dueOn = null,
        ?string $projectId = null,
        ?Quadrant $quadrant = null,
    ): TaskView {
        return self::getContainer()->get(CreateTaskHandler::class)(new CreateTask(
            $title,
            null,
            null === $projectId ? null : Ulid::fromString($projectId),
            null === $planDate ? $plan : PlanShortcut::Date,
            null === $planDate ? null : Day::of($planDate),
            null === $dueOn ? null : Day::of($dueOn),
            $quadrant,
        ));
    }

    protected static function addSubtask(TaskView $parent, string $title): TaskView
    {
        return self::getContainer()->get(AddSubtaskHandler::class)(new AddSubtask(Ulid::fromString($parent->id), $title));
    }

    protected static function createProject(string $name, ProjectColor $color = ProjectColor::Honey): ProjectView
    {
        return self::getContainer()->get(CreateProjectHandler::class)(new CreateProject($name, $color));
    }

    protected static function completeTask(TaskView $task): CompletionView
    {
        return self::getContainer()->get(CompleteTaskHandler::class)(Ulid::fromString($task->id));
    }

    /**
     * @param list<TaskView> $tasks
     *
     * @return list<string>
     */
    protected static function titles(array $tasks): array
    {
        return array_map(static fn (TaskView $task): string => $task->title, $tasks);
    }
}
