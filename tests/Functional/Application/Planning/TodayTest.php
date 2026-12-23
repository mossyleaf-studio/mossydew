<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Planning;

use App\Application\Identity\ChangeSettings\ChangeSettingsHandler;
use App\Application\Identity\ChooseLowEnergy\ChooseLowEnergyHandler;
use App\Application\Planning\ListTodayTasks\ListTodayTasksHandler;
use App\Application\Planning\ListTodayTasks\NextView;
use App\Application\Planning\ListTodayTasks\TodayView;
use App\Application\Planning\MoveOverdueToToday\MoveOverdueToTodayHandler;
use App\Application\Planning\ShowMatrix\ShowMatrixHandler;
use App\Application\Planning\SpreadEarlierTasks\SpreadEarlierTasksHandler;
use App\Domain\Planning\PlanShortcut;
use App\Domain\Planning\Quadrant;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class TodayTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testTodayGathersOpenTasksPlannedOrDueUntilToday(): void
    {
        self::actAsNewUser();
        self::createTask('Planned today', PlanShortcut::Today);
        self::createTask('Due today, planned next week', planDate: '2026-10-12', dueOn: '2026-10-06');
        self::createTask('Missed deadline', dueOn: '2026-10-01');
        self::createTask('Missed deadline, planned tomorrow', PlanShortcut::Tomorrow, dueOn: '2026-10-01');
        self::createTask('From last week', planDate: '2026-09-29');
        self::createTask('From yesterday, due tomorrow', planDate: '2026-10-05', dueOn: '2026-10-07');
        self::createTask('From yesterday, due today', planDate: '2026-10-05', dueOn: '2026-10-06');
        self::createTask('Tomorrow', PlanShortcut::Tomorrow);
        self::createTask('Someday');
        self::createTask('Due next week', dueOn: '2026-10-13');
        self::completeTask(self::createTask('Done today', PlanShortcut::Today));
        self::freezeAt('2026-10-05 08:00 UTC');
        self::completeTask(self::createTask('Done yesterday', PlanShortcut::Today));
        self::freezeAt('2026-10-06 08:00 UTC');

        $today = $this->listToday();

        self::assertSame('2026-10-06', $today->date);
        self::assertEqualsCanonicalizing(['Planned today', 'Missed deadline', 'From yesterday, due today'], self::titles($today->today));
        self::assertEqualsCanonicalizing(['From last week', 'From yesterday, due tomorrow'], self::titles($today->earlier));
        self::assertSame(['Done today'], self::titles($today->done));
    }

    public function testTodayIsOrderedByTheMatrix(): void
    {
        self::actAsNewUser();
        self::createTask('Unsorted', PlanShortcut::Today);
        self::createTask('Compost', PlanShortcut::Today, quadrant: Quadrant::Eliminate);
        self::createTask('Water', PlanShortcut::Today, quadrant: Quadrant::DoFirst);
        self::createTask('Plant', PlanShortcut::Today, quadrant: Quadrant::Schedule);
        self::createTask('Trim', PlanShortcut::Today, quadrant: Quadrant::Delegate);

        self::assertSame(['Water', 'Plant', 'Trim', 'Compost', 'Unsorted'], self::titles($this->listToday()->today));
    }

    public function testTodayStartsAtMidnightInTheUsersTimezone(): void
    {
        self::freezeAt('2026-10-06 22:30 UTC');
        self::actAsNewUser('Europe/Paris');
        self::createTask('Wednesday', planDate: '2026-10-07');
        self::createTask('Tuesday', planDate: '2026-10-06');

        $today = $this->listToday();

        self::assertSame('2026-10-07', $today->date);
        self::assertSame(['Wednesday'], self::titles($today->today));
        self::assertSame(['Tuesday'], self::titles($today->earlier));

        self::actAsNewUser('UTC');
        self::createTask('Wednesday', planDate: '2026-10-07');

        self::assertSame('2026-10-06', $this->listToday()->date);
        self::assertSame([], $this->listToday()->today);
    }

    public function testNextUpIsOnlyForAdhdMode(): void
    {
        self::actAsNewUser();
        self::createTask('Vet', PlanShortcut::Today);

        $before = $this->listToday();
        self::getContainer()->get(ChangeSettingsHandler::class)(['adhdMode' => true]);
        $after = $this->listToday();

        self::assertNull($before->next);
        self::assertSame(['Vet'], array_map(static fn (NextView $next): string => $next->task->title, $after->next ?? []));
    }

    public function testLowEnergyIsOnlyReadInAdhdMode(): void
    {
        self::actAsNewUser();
        self::createTask('Vet', PlanShortcut::Today);

        self::getContainer()->get(ChooseLowEnergyHandler::class)(true);
        $before = $this->listToday();
        self::getContainer()->get(ChangeSettingsHandler::class)(['adhdMode' => true]);
        $after = $this->listToday();

        self::assertNull($before->lowEnergy);
        self::assertTrue($after->lowEnergy);
    }

    public function testNextUpListsEverySuggestionInPolicyOrderInTheUsersTimezone(): void
    {
        self::freezeAt('2026-10-06 22:30 UTC');
        self::actAsNewUser('Europe/Paris');
        self::getContainer()->get(ChangeSettingsHandler::class)(['adhdMode' => true]);
        self::createTask('Water', planDate: '2026-10-07', quadrant: Quadrant::DoFirst);
        foreach ([1, 2, 3, 4, 5] as $number) {
            self::createTask("Plant $number", planDate: '2026-10-07', quadrant: Quadrant::Schedule);
        }
        self::createTask('Due in Paris', dueOn: '2026-10-07');

        $next = $this->listToday()->next ?? [];

        self::assertCount(7, $next);
        self::assertSame([
            ['Due in Paris', 'due', '2026-10-07'],
            ['Water', 'do_first', null],
            ['Plant 1', 'schedule', null],
            ['Plant 2', 'schedule', null],
            ['Plant 3', 'schedule', null],
            ['Plant 4', 'schedule', null],
            ['Plant 5', 'schedule', null],
        ], array_map(static fn (NextView $view): array => [$view->task->title, $view->reason, $view->dueOn], $next));
    }

    public function testDoneTodayFollowsTheUsersTimezone(): void
    {
        self::actAsNewUser('Europe/Paris');
        self::freezeAt('2026-10-06 21:30 UTC');
        self::completeTask(self::createTask('Late on Tuesday'));
        self::freezeAt('2026-10-06 22:30 UTC');
        self::completeTask(self::createTask('Just after midnight'));
        self::freezeAt('2026-10-07 08:00 UTC');

        self::assertSame(['Just after midnight'], self::titles($this->listToday()->done), 'Completion instants are stored in the server time zone but Day::startOf() binds the day window in the user time zone.');
    }

    public function testMoveOverdueToTodayPlansEarlierTasksForToday(): void
    {
        self::actAsNewUser();
        self::createTask('Last week', planDate: '2026-09-29');
        self::createTask('Yesterday', planDate: '2026-10-05');
        self::createTask('Today', PlanShortcut::Today);
        self::createTask('Tomorrow', PlanShortcut::Tomorrow);
        self::createTask('Someday');
        self::freezeAt('2026-10-04 08:00 UTC');
        self::completeTask(self::createTask('Done long ago', PlanShortcut::Today));
        self::freezeAt('2026-10-06 08:00 UTC');

        self::assertSame(2, self::getContainer()->get(MoveOverdueToTodayHandler::class)());

        $today = $this->listToday();
        self::assertEqualsCanonicalizing(['Last week', 'Yesterday', 'Today'], self::titles($today->today));
        self::assertSame([], $today->earlier);
        self::assertSame(0, self::getContainer()->get(MoveOverdueToTodayHandler::class)());
    }

    public function testSpreadPlansEarlierTasksThreeADayFromTomorrowInListOrder(): void
    {
        self::actAsNewUser();
        self::createTask('Compost', planDate: '2026-10-01', quadrant: Quadrant::Eliminate);
        self::createTask('Trim', planDate: '2026-10-01', quadrant: Quadrant::Delegate);
        self::createTask('Water', planDate: '2026-10-01', quadrant: Quadrant::DoFirst);
        self::createTask('Plant', planDate: '2026-10-01', quadrant: Quadrant::Schedule);
        self::createTask('Loose 1', planDate: '2026-10-01');
        self::createTask('Loose 2', planDate: '2026-10-01');
        self::createTask('Loose 3', planDate: '2026-10-01');
        self::createTask('Due today', planDate: '2026-10-05', dueOn: '2026-10-06');
        self::createTask('Planned today', PlanShortcut::Today);
        self::createTask('Someday');
        self::completeTask(self::createTask('Done', planDate: '2026-10-01'));
        $order = self::titles($this->listToday()->earlier);

        self::assertSame(['Water', 'Plant', 'Trim', 'Compost'], \array_slice($order, 0, 4));
        self::assertSame(7, self::getContainer()->get(SpreadEarlierTasksHandler::class)());

        $days = self::plannedDays();
        self::assertSame(['2026-10-07', '2026-10-07', '2026-10-07', '2026-10-08', '2026-10-08', '2026-10-08', '2026-10-09'], array_map(static fn (string $title): ?string => $days[$title], $order));
        self::assertSame(['2026-10-05', '2026-10-06', null], [$days['Due today'], $days['Planned today'], $days['Someday']]);
        self::assertSame([], $this->listToday()->earlier);
        self::assertSame(0, self::getContainer()->get(SpreadEarlierTasksHandler::class)());
    }

    public function testSpreadNeverPlansATaskAfterItsDeadline(): void
    {
        self::actAsNewUser();
        self::createTask('Water', planDate: '2026-10-01', quadrant: Quadrant::DoFirst);
        self::createTask('Plant', planDate: '2026-10-01', quadrant: Quadrant::Schedule);
        self::createTask('Trim', planDate: '2026-10-01', quadrant: Quadrant::Delegate);
        self::createTask('Compost', planDate: '2026-10-01', dueOn: '2026-10-07', quadrant: Quadrant::Eliminate);
        self::createTask('Loose', planDate: '2026-10-01', dueOn: '2026-10-20');

        self::getContainer()->get(SpreadEarlierTasksHandler::class)();

        $days = self::plannedDays();
        self::assertSame(['2026-10-07', '2026-10-08'], [$days['Compost'], $days['Loose']]);
    }

    public function testSpreadStartsTomorrowInTheUsersTimezone(): void
    {
        self::freezeAt('2026-10-06 22:30 UTC');
        self::actAsNewUser('Europe/Paris');
        self::createTask('Tuesday', planDate: '2026-10-06');

        self::assertSame(1, self::getContainer()->get(SpreadEarlierTasksHandler::class)());
        self::assertSame('2026-10-08', self::plannedDays()['Tuesday']);
    }

    /**
     * @return array<string, ?string>
     */
    private static function plannedDays(): array
    {
        $matrix = self::getContainer()->get(ShowMatrixHandler::class)();

        return array_combine(self::titles($matrix), array_column($matrix, 'plannedOn'));
    }

    private function listToday(): TodayView
    {
        return self::getContainer()->get(ListTodayTasksHandler::class)();
    }
}
