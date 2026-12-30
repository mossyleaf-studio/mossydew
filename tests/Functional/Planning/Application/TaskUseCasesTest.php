<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Application;

use App\Gamification\Application\ShowPlayer\ShowPlayerHandler;
use App\Planning\Application\CreateTask\CreateTask;
use App\Planning\Application\CreateTask\CreateTaskHandler;
use App\Planning\Application\DeleteTask\DeleteTaskHandler;
use App\Planning\Application\EditTask\EditTask;
use App\Planning\Application\EditTask\EditTaskHandler;
use App\Planning\Application\EstimateTask\EstimateTask;
use App\Planning\Application\EstimateTask\EstimateTaskHandler;
use App\Planning\Application\ListSubtasks\ListSubtasksHandler;
use App\Planning\Application\PlanTask\PlanTask;
use App\Planning\Application\PlanTask\PlanTaskHandler;
use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Exception\DoneTaskCannotRepeat;
use App\Planning\Domain\Exception\EmptyTaskTitle;
use App\Planning\Domain\Exception\MissingPlanDate;
use App\Planning\Domain\Exception\RevisionWithoutExternalId;
use App\Planning\Domain\Exception\TaskAlreadyDone;
use App\Planning\Domain\Exception\TaskNotDone;
use App\Planning\Domain\PlanShortcut;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Recurrence;
use App\Planning\Domain\RecurrenceUnit;
use App\Planning\Domain\Task;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use App\Shared\Domain\Day;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class TaskUseCasesTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testCreateATaskWithEverything(): void
    {
        $project = self::createProject('Home');

        $task = self::getContainer()->get(CreateTaskHandler::class)(new CreateTask(
            "  Book   the vet\n",
            ' Bring the booklet ',
            Ulid::fromString($project->id),
            PlanShortcut::Tomorrow,
            null,
            Day::of('2026-10-09'),
            Quadrant::DoFirst,
        ));

        self::assertSame(
            ['Book the vet', 'Bring the booklet', $project->id, '2026-10-07', '2026-10-09', 'do_first', 0, false, null],
            [$task->title, $task->notes, $task->projectId, $task->plannedOn, $task->dueOn, $task->quadrant, $task->rank, $task->done, $task->completedAt],
        );
    }

    public function testARevisionWithoutAnExternalIdCreatesNothing(): void
    {
        try {
            self::getContainer()->get(CreateTaskHandler::class)(new CreateTask('Book the vet', externalRevision: '2'));
            self::fail('The revision was accepted.');
        } catch (RevisionWithoutExternalId) {
            self::assertSame(0, self::getContainer()->get(EntityManagerInterface::class)->getRepository(Task::class)->count());
        }
    }

    public function testANewTaskGoesLastInItsQuadrant(): void
    {
        self::createTask('First', quadrant: Quadrant::Schedule);
        self::createTask('Second', quadrant: Quadrant::Schedule);
        self::createTask('Elsewhere', quadrant: Quadrant::DoFirst);

        self::assertSame(2, self::createTask('Third', quadrant: Quadrant::Schedule)->rank);
    }

    public function testTitleIsRequired(): void
    {
        $this->expectExceptionObject(new EmptyTaskTitle());

        self::createTask(" \n ");
    }

    #[DataProvider('plans')]
    public function testPlanTask(PlanShortcut $when, ?string $date, ?string $plannedOn): void
    {
        $task = self::createTask('Vet', PlanShortcut::Today);

        self::assertSame($plannedOn, $this->plan($task, $when, $date)->plannedOn);
    }

    /** @return iterable<array{PlanShortcut, ?string, ?string}> */
    public static function plans(): iterable
    {
        yield 'today' => [PlanShortcut::Today, null, '2026-10-06'];
        yield 'tomorrow' => [PlanShortcut::Tomorrow, null, '2026-10-07'];
        yield 'next week' => [PlanShortcut::NextWeek, null, '2026-10-12'];
        yield 'picked date' => [PlanShortcut::Date, '2026-11-02', '2026-11-02'];
        yield 'not planned' => [PlanShortcut::None, null, null];
    }

    public function testPlanningResolvesInTheUsersTimezone(): void
    {
        self::freezeAt('2026-10-11 22:30 UTC');
        $task = self::createTask('Vet');

        self::assertSame('2026-10-12', $this->plan($task, PlanShortcut::Today)->plannedOn);
        self::assertSame('2026-10-19', $this->plan($task, PlanShortcut::NextWeek)->plannedOn);
    }

    public function testPickedDateIsRequired(): void
    {
        $task = self::createTask('Vet');

        $this->expectExceptionObject(new MissingPlanDate());

        $this->plan($task, PlanShortcut::Date);
    }

    public function testPlanningWithSubtasksMovesTheOpenOnesAndEarnsNothing(): void
    {
        $parent = self::createTask('Fox drawing', PlanShortcut::Today);
        self::addSubtask($parent, 'Sketch');
        self::completeTask(self::addSubtask($parent, 'Ink'));
        $before = self::getContainer()->get(ShowPlayerHandler::class)();

        self::assertNull($this->plan($parent, PlanShortcut::None, withSubtasks: true)->plannedOn);
        self::assertSame(['Sketch' => null, 'Ink' => '2026-10-06'], $this->subtaskDays($parent));

        $after = self::getContainer()->get(ShowPlayerHandler::class)();
        self::assertSame([$before->xp, $before->dew, $before->streak], [$after->xp, $after->dew, $after->streak]);
    }

    public function testPlanningWithoutSubtasksLeavesThemWhereTheyAre(): void
    {
        $parent = self::createTask('Fox drawing', PlanShortcut::Today);
        self::addSubtask($parent, 'Sketch');

        self::assertSame('2026-10-07', $this->plan($parent, PlanShortcut::Tomorrow)->plannedOn);
        self::assertSame(['Sketch' => '2026-10-06'], $this->subtaskDays($parent));
    }

    public function testEditTask(): void
    {
        $home = self::createProject('Home');
        $work = self::createProject('Work');
        $task = self::createTask('Vet', PlanShortcut::Today, dueOn: '2026-10-09', projectId: $home->id, quadrant: Quadrant::Delegate);

        $moved = $this->edit($task, 'Vet appointment', 'Morning', $work->id, '2026-10-20');
        self::assertSame(['Vet appointment', 'Morning', $work->id, '2026-10-20', '2026-10-06', 'delegate'], [$moved->title, $moved->notes, $moved->projectId, $moved->dueOn, $moved->plannedOn, $moved->quadrant]);

        $cleared = $this->edit($task, 'Vet appointment', '  ', null, null);
        self::assertSame([null, null, null], [$cleared->notes, $cleared->projectId, $cleared->dueOn]);
    }

    public function testEditTaskRecurrence(): void
    {
        $task = self::createTask('Water the ferns', PlanShortcut::Today);

        $repeating = $this->edit($task, 'Water the ferns', null, null, null, new Recurrence(2, RecurrenceUnit::Week));
        self::assertSame([2, 'week'], [$repeating->recurrence?->interval, $repeating->recurrence?->unit]);
        self::assertSame('week', self::getContainer()->get(ShowMatrixHandler::class)()[0]->recurrence?->unit);

        self::assertNull($this->edit($task, 'Water the ferns', null, null, null)->recurrence);
    }

    public function testADoneTaskCannotStartRepeating(): void
    {
        $task = self::createTask('Water the ferns');
        self::completeTask($task);

        $this->expectExceptionObject(new DoneTaskCannotRepeat('Water the ferns'));

        $this->edit($task, 'Water the ferns', null, null, null, new Recurrence(1, RecurrenceUnit::Week));
    }

    public function testCompleteReopenAndDelete(): void
    {
        $task = self::createTask('Vet');
        $id = Ulid::fromString($task->id);

        self::assertTrue(self::completeTask($task)->task->done);

        $reopened = self::getContainer()->get(ReopenTaskHandler::class)($id);
        self::assertFalse($reopened->done);
        self::assertNull($reopened->completedAt);

        self::getContainer()->get(DeleteTaskHandler::class)($id);
        self::assertSame([], self::getContainer()->get(ShowMatrixHandler::class)());
    }

    public function testCompletingADoneTaskThrows(): void
    {
        $task = self::createTask('Vet');
        self::completeTask($task);

        $this->expectExceptionObject(new TaskAlreadyDone('Vet'));

        self::completeTask($task);
    }

    public function testReopeningAnOpenTaskThrows(): void
    {
        $task = self::createTask('Vet');

        $this->expectExceptionObject(new TaskNotDone('Vet'));

        self::getContainer()->get(ReopenTaskHandler::class)(Ulid::fromString($task->id));
    }

    private function plan(TaskView $task, PlanShortcut $when, ?string $date = null, bool $withSubtasks = false): TaskView
    {
        return self::getContainer()->get(PlanTaskHandler::class)(new PlanTask(Ulid::fromString($task->id), $when, null === $date ? null : Day::of($date), $withSubtasks));
    }

    /** @return array<mixed> */
    private function subtaskDays(TaskView $parent): array
    {
        return array_column(self::getContainer()->get(ListSubtasksHandler::class)(Ulid::fromString($parent->id)), 'plannedOn', 'title');
    }

    public function testEditingKeepsTheEstimate(): void
    {
        $task = self::createTask('Vet');
        self::getContainer()->get(EstimateTaskHandler::class)(new EstimateTask(Ulid::fromString($task->id), 30));

        self::assertSame(30, $this->edit($task, 'Vet appointment', null, null, null)->estimateMinutes);
    }

    private function edit(TaskView $task, string $title, ?string $notes, ?string $projectId, ?string $dueOn, ?Recurrence $recurrence = null): TaskView
    {
        return self::getContainer()->get(EditTaskHandler::class)(new EditTask(
            Ulid::fromString($task->id),
            $title,
            $notes,
            null === $projectId ? null : Ulid::fromString($projectId),
            null === $dueOn ? null : Day::of($dueOn),
            $recurrence,
        ));
    }
}
