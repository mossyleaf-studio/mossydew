<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Planning;

use App\Application\Planning\EditTask\EditTask;
use App\Application\Planning\EditTask\EditTaskHandler;
use App\Application\Planning\EstimateTask\EstimateTask;
use App\Application\Planning\EstimateTask\EstimateTaskHandler;
use App\Application\Planning\ShowMatrix\ShowMatrixHandler;
use App\Application\Planning\TaskView;
use App\Application\Planning\WrapUpDay\WrappedUpDay;
use App\Application\Planning\WrapUpDay\WrapUpDayHandler;
use App\Domain\Planning\PlanShortcut;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Recurrence;
use App\Domain\Planning\RecurrenceUnit;
use App\Domain\Shared\Day;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class WrapUpDayTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testWrapUpPlansTodaysOpenTasksNotDueForTomorrowInListOrder(): void
    {
        self::actAsNewUser();
        $water = self::createTask('Water', PlanShortcut::Today, quadrant: Quadrant::DoFirst);
        $plant = self::createTask('Plant', PlanShortcut::Today, quadrant: Quadrant::Schedule);
        $loose = self::createTask('Loose', PlanShortcut::Today);
        self::createTask('Due today', PlanShortcut::Today, dueOn: '2026-10-06');
        self::createTask('Was due', planDate: '2026-10-06', dueOn: '2026-10-03');
        self::createTask('Earlier', planDate: '2026-10-01');
        self::createTask('Tomorrow', PlanShortcut::Tomorrow);
        self::createTask('Someday');
        self::completeTask(self::createTask('Done', PlanShortcut::Today));

        $result = $this->wrapUp();

        self::assertSame('2026-10-06', $result->date);
        self::assertSame([$water->id, $plant->id, $loose->id], $result->ids);
        self::assertEquals([
            'Water' => '2026-10-07',
            'Plant' => '2026-10-07',
            'Loose' => '2026-10-07',
            'Due today' => '2026-10-06',
            'Was due' => '2026-10-06',
            'Earlier' => '2026-10-01',
            'Tomorrow' => '2026-10-07',
            'Someday' => null,
        ], self::plannedDays());
        self::assertSame([], $this->wrapUp()->ids);
    }

    public function testWrapUpKeepsEverythingButThePlannedDay(): void
    {
        self::actAsNewUser();
        $project = self::createProject('Garden');
        $task = self::createTask('Water', PlanShortcut::Today, dueOn: '2026-10-20', projectId: $project->id, quadrant: Quadrant::Delegate);
        self::getContainer()->get(EstimateTaskHandler::class)(new EstimateTask(Ulid::fromString($task->id), 60));
        self::getContainer()->get(EditTaskHandler::class)(new EditTask(Ulid::fromString($task->id), 'Water', null, Ulid::fromString($project->id), Day::of('2026-10-20'), new Recurrence(1, RecurrenceUnit::Week)));
        $before = self::withoutPlannedOn(self::matrix()[0]);

        self::assertSame([$task->id], $this->wrapUp()->ids);

        $after = self::matrix()[0];
        self::assertSame('2026-10-07', $after->plannedOn);
        self::assertEquals($before, self::withoutPlannedOn($after));
    }

    public function testEachSubtaskIsJudgedAlone(): void
    {
        self::actAsNewUser();
        $draw = self::createTask('Draw', PlanShortcut::Today);
        $sketch = self::addSubtask($draw, 'Sketch');
        $ink = self::addSubtask($draw, 'Ink');
        self::getContainer()->get(EditTaskHandler::class)(new EditTask(Ulid::fromString($ink->id), 'Ink', null, null, Day::of('2026-10-06'), null));
        self::completeTask(self::addSubtask($draw, 'Frame'));

        $result = $this->wrapUp();

        self::assertEqualsCanonicalizing([$draw->id, $sketch->id], $result->ids);
        $days = self::plannedDays();
        self::assertSame('2026-10-07', $days['Draw']);
        self::assertSame('2026-10-07', $days['Sketch']);
        self::assertSame('2026-10-06', $days['Ink']);
    }

    public function testAnotherUsersTasksAreNeverMoved(): void
    {
        $them = self::actAsNewUser();
        self::createTask('Theirs', PlanShortcut::Today);
        self::actAsNewUser();
        $mine = self::createTask('Mine', PlanShortcut::Today);

        self::assertSame([$mine->id], $this->wrapUp()->ids);

        self::actAs($them);
        self::assertSame('2026-10-06', self::plannedDays()['Theirs']);
    }

    public function testTodayAndTomorrowAreTheUsersInTheirTimezone(): void
    {
        self::freezeAt('2026-10-06 22:30 UTC');
        self::actAsNewUser('Europe/Paris');
        self::createTask('Local today', planDate: '2026-10-07');
        self::createTask('Server today', planDate: '2026-10-06');

        $result = $this->wrapUp();

        self::assertSame('2026-10-07', $result->date);
        self::assertCount(1, $result->ids);
        self::assertEquals(['Local today' => '2026-10-08', 'Server today' => '2026-10-06'], self::plannedDays());

        self::freezeAt('2026-10-06 03:00 UTC');
        self::actAsNewUser('America/Los_Angeles');
        self::createTask('Pacific today', planDate: '2026-10-05');

        $result = $this->wrapUp();

        self::assertSame('2026-10-05', $result->date);
        self::assertSame(['Pacific today' => '2026-10-06'], self::plannedDays());
    }

    private function wrapUp(): WrappedUpDay
    {
        return self::getContainer()->get(WrapUpDayHandler::class)();
    }

    /**
     * @return list<TaskView>
     */
    private static function matrix(): array
    {
        return self::getContainer()->get(ShowMatrixHandler::class)();
    }

    /**
     * @return array<string, ?string>
     */
    private static function plannedDays(): array
    {
        $matrix = self::matrix();

        return array_combine(self::titles($matrix), array_column($matrix, 'plannedOn'));
    }

    /**
     * @return array<mixed>
     */
    private static function withoutPlannedOn(TaskView $view): array
    {
        return array_diff_key(get_object_vars($view), ['plannedOn' => true]);
    }
}
