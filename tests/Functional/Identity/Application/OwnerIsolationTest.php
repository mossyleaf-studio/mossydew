<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Application;

use App\Planning\Application\ClassifyTask\ClassifyTask;
use App\Planning\Application\ClassifyTask\ClassifyTaskHandler;
use App\Planning\Application\DeleteProject\DeleteProjectHandler;
use App\Planning\Application\DeleteTask\DeleteTaskHandler;
use App\Planning\Application\EditProject\EditProject;
use App\Planning\Application\EditProject\EditProjectHandler;
use App\Planning\Application\EditTask\EditTask;
use App\Planning\Application\EditTask\EditTaskHandler;
use App\Planning\Application\EstimateTask\EstimateTask;
use App\Planning\Application\EstimateTask\EstimateTaskHandler;
use App\Planning\Application\ListInboxTasks\ListInboxTasksHandler;
use App\Planning\Application\ListProjects\ListProjectsHandler;
use App\Planning\Application\ListProjectTasks\ListProjectTasksHandler;
use App\Planning\Application\ListTodayTasks\ListTodayTasksHandler;
use App\Planning\Application\ListUpcomingTasks\ListUpcomingTasksHandler;
use App\Planning\Application\MoveOverdueToToday\MoveOverdueToTodayHandler;
use App\Planning\Application\PlanTask\PlanTask;
use App\Planning\Application\PlanTask\PlanTaskHandler;
use App\Planning\Application\ProjectView;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrant;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrantHandler;
use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\SpreadEarlierTasks\SpreadEarlierTasksHandler;
use App\Planning\Application\TaskView;
use App\Planning\Application\WrapUpDay\WrapUpDayHandler;
use App\Planning\Domain\PlanShortcut;
use App\Planning\Domain\ProjectColor;
use App\Planning\Domain\Quadrant;
use App\Progress\Application\CompleteTask\CompleteTaskHandler;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use App\Shared\Domain\Exception\NotFound;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class OwnerIsolationTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    private TaskView $task;
    private ProjectView $project;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
        $this->project = self::createProject('Secret project');
        $this->task = self::createTask('Secret task', planDate: '2026-10-01', projectId: $this->project->id, quadrant: Quadrant::DoFirst);
        self::createTask('Secret inbox', PlanShortcut::Tomorrow);
        self::actAsNewUser();
    }

    /**
     * @param \Closure(Ulid, Ulid): mixed $action
     */
    #[DataProvider('actionsOnAnotherUsersData')]
    public function testAnotherUsersDataIsNotFound(\Closure $action, string $subject): void
    {
        try {
            $action(Ulid::fromString($this->task->id), Ulid::fromString($this->project->id));
        } catch (NotFound $notFound) {
            self::assertSame($subject, $notFound->parameters()['subject']);

            return;
        }

        self::fail('Another user\'s data was reachable.');
    }

    /** @return iterable<array{\Closure(Ulid, Ulid): mixed, string}> */
    public static function actionsOnAnotherUsersData(): iterable
    {
        yield 'complete task' => [static fn (Ulid $task): mixed => self::getContainer()->get(CompleteTaskHandler::class)($task), 'task'];
        yield 'reopen task' => [static fn (Ulid $task): mixed => self::getContainer()->get(ReopenTaskHandler::class)($task), 'task'];
        yield 'edit task' => [static fn (Ulid $task): mixed => self::getContainer()->get(EditTaskHandler::class)(new EditTask($task, 'Mine now', null, null, null, null)), 'task'];
        yield 'plan task' => [static fn (Ulid $task): mixed => self::getContainer()->get(PlanTaskHandler::class)(new PlanTask($task, PlanShortcut::Today)), 'task'];
        yield 'classify task' => [static fn (Ulid $task): mixed => self::getContainer()->get(ClassifyTaskHandler::class)(new ClassifyTask($task, Quadrant::Eliminate)), 'task'];
        yield 'estimate task' => [static fn (Ulid $task): mixed => self::getContainer()->get(EstimateTaskHandler::class)(new EstimateTask($task, 60)), 'task'];
        yield 'reorder task' => [static function (Ulid $task): void {
            self::getContainer()->get(ReorderQuadrantHandler::class)(new ReorderQuadrant(Quadrant::Eliminate, [$task]));
        }, 'task'];
        yield 'delete task' => [static function (Ulid $task): void {
            self::getContainer()->get(DeleteTaskHandler::class)($task);
        }, 'task'];
        yield 'list project tasks' => [static fn (Ulid $task, Ulid $project): mixed => self::getContainer()->get(ListProjectTasksHandler::class)($project), 'project'];
        yield 'edit project' => [static fn (Ulid $task, Ulid $project): mixed => self::getContainer()->get(EditProjectHandler::class)(new EditProject($project, 'Mine now', ProjectColor::Fjord)), 'project'];
        yield 'delete project' => [static function (Ulid $task, Ulid $project): void {
            self::getContainer()->get(DeleteProjectHandler::class)($project);
        }, 'project'];
        yield 'file a task under it' => [static fn (Ulid $task, Ulid $project): mixed => self::createTask('Mine', projectId: (string) $project), 'project'];
    }

    public function testListsShowOnlyOwnData(): void
    {
        self::createTask('Mine', PlanShortcut::Today);

        self::assertSame([], self::getContainer()->get(ListProjectsHandler::class)());
        self::assertSame(['Mine'], self::titles(self::getContainer()->get(ShowMatrixHandler::class)()));
        self::assertSame(['Mine'], self::titles(self::getContainer()->get(ListInboxTasksHandler::class)()));
        self::assertSame(['Mine'], self::titles(self::getContainer()->get(ListUpcomingTasksHandler::class)()->tasks));
        $today = self::getContainer()->get(ListTodayTasksHandler::class)();
        self::assertSame([[], []], [self::titles($today->earlier), self::titles($today->done)]);
        self::assertSame(0, self::getContainer()->get(MoveOverdueToTodayHandler::class)());
        self::assertSame(0, self::getContainer()->get(SpreadEarlierTasksHandler::class)());
        self::assertCount(1, self::getContainer()->get(WrapUpDayHandler::class)()->ids);
    }

    public function testMyNewTaskGoesFirstInAQuadrantOnlyAnotherUserUses(): void
    {
        self::assertSame(0, self::createTask('Mine', quadrant: Quadrant::DoFirst)->rank);
    }
}
