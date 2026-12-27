<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Planning;

use App\Domain\Identity\User;
use App\Domain\Planning\Exception\DoneTaskCannotRepeat;
use App\Domain\Planning\Exception\EmptyTaskTitle;
use App\Domain\Planning\Exception\ProjectOfAnotherOwner;
use App\Domain\Planning\Exception\TaskAlreadyDone;
use App\Domain\Planning\Exception\TaskNotDone;
use App\Domain\Planning\Exception\UnknownEstimate;
use App\Domain\Planning\Project;
use App\Domain\Planning\ProjectColor;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Recurrence;
use App\Domain\Planning\RecurrenceUnit;
use App\Domain\Planning\Task;
use App\Domain\Shared\Day;
use App\Domain\Shared\Exception\DayOutOfRange;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TaskTest extends TestCase
{
    private const string NOW = '2026-10-06 09:00:00';

    #[DataProvider('blankTitles')]
    public function testTitleIsRequired(string $title): void
    {
        $this->expectExceptionObject(new EmptyTaskTitle());

        $this->task($title);
    }

    /** @return iterable<array{string}> */
    public static function blankTitles(): iterable
    {
        yield 'empty' => [''];
        yield 'spaces' => ['   '];
        yield 'new lines and tabs' => ["\n\t "];
    }

    public function testTitleWhitespaceIsCollapsed(): void
    {
        $task = $this->task("  Water   the\tfern \n tonight ");

        self::assertSame('Water the fern tonight', $task->title());

        $task->rename(" Water \n\n the fern ");

        self::assertSame('Water the fern', $task->title());
    }

    public function testTitleIsCutAtMaxLength(): void
    {
        self::assertSame(Task::MAX_TITLE_LENGTH, mb_strlen($this->task(str_repeat('é', Task::MAX_TITLE_LENGTH + 20))->title()));
    }

    public function testCutTitleIsTrimmedAgain(): void
    {
        $short = str_repeat('a', Task::MAX_TITLE_LENGTH - 1);

        self::assertSame($short, $this->task($short.' more')->title());
    }

    public function testBlankNotesAreCleared(): void
    {
        $task = $this->task('Vet');

        $task->describe('  Bring the booklet ');
        self::assertSame('Bring the booklet', $task->notes());

        $task->describe('   ');
        self::assertNull($task->notes());

        $task->describe("\u{00A0}\u{3000}");
        self::assertNull($task->notes());
    }

    public function testPlanningAndDeadlineAreDays(): void
    {
        $task = $this->task('Vet');

        $task->planFor(new \DateTimeImmutable('2026-10-08 17:45', new \DateTimeZone('Europe/Paris')));
        $task->dueBy(new \DateTimeImmutable('2026-10-10 23:59'));

        self::assertEquals(Day::of('2026-10-08'), $task->plannedOn());
        self::assertEquals(Day::of('2026-10-10'), $task->dueOn());

        $task->unplan();
        $task->clearDeadline();

        self::assertNull($task->plannedOn());
        self::assertNull($task->dueOn());
    }

    #[DataProvider('earlierCases')]
    public function testWaitsFromEarlier(?string $plannedOn, ?string $dueOn, bool $waits): void
    {
        $task = $this->task('Vet');
        if (null !== $plannedOn) {
            $task->planFor(Day::of($plannedOn));
        }
        if (null !== $dueOn) {
            $task->dueBy(Day::of($dueOn));
        }

        self::assertSame($waits, $task->waitsFromEarlier(new \DateTimeImmutable('2026-10-06 09:00')));
    }

    /**
     * @return iterable<string, array{?string, ?string, bool}>
     */
    public static function earlierCases(): iterable
    {
        yield 'no plan' => [null, null, false];
        yield 'planned today' => ['2026-10-06', null, false];
        yield 'planned earlier, no deadline' => ['2026-10-01', null, true];
        yield 'planned earlier, due tomorrow' => ['2026-10-01', '2026-10-07', true];
        yield 'planned earlier, due today' => ['2026-10-01', '2026-10-06', false];
        yield 'planned earlier, deadline past' => ['2026-10-01', '2026-10-03', false];
        yield 'planned tomorrow' => ['2026-10-07', null, false];
    }

    #[DataProvider('tomorrowCases')]
    public function testWaitsForTomorrow(?string $plannedOn, ?string $dueOn, bool $done, bool $waits): void
    {
        $task = $this->task('Vet');
        if (null !== $plannedOn) {
            $task->planFor(Day::of($plannedOn));
        }
        if (null !== $dueOn) {
            $task->dueBy(Day::of($dueOn));
        }
        if ($done) {
            $task->complete(new \DateTimeImmutable(self::NOW));
        }

        self::assertSame($waits, $task->waitsForTomorrow(new \DateTimeImmutable('2026-10-06 09:00')));
    }

    /**
     * @return iterable<string, array{?string, ?string, bool, bool}>
     */
    public static function tomorrowCases(): iterable
    {
        yield 'planned today, no deadline' => ['2026-10-06', null, false, true];
        yield 'planned today, due tomorrow' => ['2026-10-06', '2026-10-07', false, true];
        yield 'planned today, done' => ['2026-10-06', null, true, false];
        yield 'planned today, due today' => ['2026-10-06', '2026-10-06', false, false];
        yield 'planned today, deadline past' => ['2026-10-06', '2026-10-03', false, false];
        yield 'planned yesterday' => ['2026-10-05', null, false, false];
        yield 'planned tomorrow' => ['2026-10-07', null, false, false];
        yield 'unplanned, due today' => [null, '2026-10-06', false, false];
    }

    public function testCompletingTwiceThrows(): void
    {
        $task = $this->task('Vet');
        $task->complete(new \DateTimeImmutable(self::NOW));

        $this->expectExceptionObject(new TaskAlreadyDone('Vet'));

        $task->complete(new \DateTimeImmutable(self::NOW));
    }

    public function testReopeningAnOpenTaskThrows(): void
    {
        $this->expectExceptionObject(new TaskNotDone('Vet'));

        $this->task('Vet')->reopen();
    }

    public function testReopenThenComplete(): void
    {
        $task = $this->task('Vet');
        $task->complete(new \DateTimeImmutable(self::NOW));
        self::assertTrue($task->isDone());

        $task->reopen();
        self::assertFalse($task->isDone());
        self::assertNull($task->completedAt());

        $task->complete(new \DateTimeImmutable('2026-10-07 10:00'));
        self::assertEquals(new \DateTimeImmutable('2026-10-07 10:00'), $task->completedAt());
    }

    public function testRewardIsClaimedOnceEver(): void
    {
        $task = $this->task('Vet');
        $now = new \DateTimeImmutable(self::NOW);

        self::assertFalse($task->claimReward($now));

        $task->complete($now);
        self::assertTrue($task->claimReward($now));
        self::assertFalse($task->claimReward($now));

        $task->reopen();
        $task->complete($now);
        self::assertFalse($task->claimReward($now));
    }

    public function testReopeningForfeitsACreditedRewardSoItCanBeClaimedAgain(): void
    {
        $task = $this->task('Vet');
        $now = new \DateTimeImmutable(self::NOW);
        $task->complete($now);
        $task->claimReward($now);
        $task->creditXp(21);
        $task->creditDew(6);

        $task->reopen();
        self::assertSame([21, 6], [$task->rewardXp(), $task->rewardDew()]);
        $task->forfeitReward();
        self::assertSame([null, null], [$task->rewardXp(), $task->rewardDew()]);

        $task->complete($now);
        self::assertTrue($task->claimReward($now));
    }

    public function testIsOnTimeUntilTheDeadlineIncluded(): void
    {
        $task = $this->task('Vet');
        self::assertFalse($task->isOnTime(Day::of('2026-10-06')));

        $task->dueBy(Day::of('2026-10-08'));

        self::assertTrue($task->isOnTime(Day::of('2026-10-06')));
        self::assertTrue($task->isOnTime(Day::of('2026-10-08')));
        self::assertFalse($task->isOnTime(Day::of('2026-10-09')));
    }

    public function testClassifyAndUnclassify(): void
    {
        $task = $this->task('Vet');

        $task->classify(Quadrant::Schedule, 3);
        self::assertSame(Quadrant::Schedule, $task->quadrant());
        self::assertSame(3, $task->rank());

        $task->unclassify();
        self::assertNull($task->quadrant());
        self::assertSame(0, $task->rank());
    }

    public function testFileUnderOwnProjectAndDetach(): void
    {
        $owner = $this->user('louis@example.com');
        $task = Task::create($owner, 'Vet', new \DateTimeImmutable(self::NOW));
        $project = Project::create($owner, 'Home', ProjectColor::Berry, new \DateTimeImmutable(self::NOW), 0);

        $task->fileUnder($project);
        self::assertSame($project, $task->project());

        $task->detach();
        self::assertNull($task->project());
    }

    public function testCannotBeFiledUnderAnotherOwnersProject(): void
    {
        $task = Task::create($this->user('louis@example.com'), 'Vet', new \DateTimeImmutable(self::NOW));
        $project = Project::create($this->user('other@example.com'), 'Home', ProjectColor::Berry, new \DateTimeImmutable(self::NOW), 0);

        $this->expectExceptionObject(new ProjectOfAnotherOwner());

        $task->fileUnder($project);
    }

    public function testRepeatAndStopRepeating(): void
    {
        $task = $this->task('Water the ferns');
        self::assertNull($task->recurrence());

        $task->repeat(new Recurrence(2, RecurrenceUnit::Week));
        self::assertEquals(new Recurrence(2, RecurrenceUnit::Week), $task->recurrence());

        $task->repeat(null);
        self::assertNull($task->recurrence());
    }

    public function testOnlyOpenTasksCanRepeat(): void
    {
        $task = $this->task('Water the ferns');
        $task->complete(new \DateTimeImmutable(self::NOW));
        $task->repeat(null);

        $this->expectExceptionObject(new DoneTaskCannotRepeat('Water the ferns'));

        $task->repeat(new Recurrence(1, RecurrenceUnit::Week));
    }

    public function testATaskThatDoesNotRepeatHasNoNextOccurrence(): void
    {
        $task = $this->task('Vet');
        $task->complete(new \DateTimeImmutable(self::NOW));

        self::assertNull($task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW)));
    }

    public function testAnOpenTaskHasNoNextOccurrenceYet(): void
    {
        $task = $this->task('Water the ferns');
        $task->repeat(new Recurrence(1, RecurrenceUnit::Week));

        $this->expectExceptionObject(new TaskNotDone('Water the ferns'));

        $task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW));
    }

    #[DataProvider('occurrences')]
    public function testNextOccurrenceDates(?string $plannedOn, ?string $dueOn, Recurrence $recurrence, ?string $nextPlannedOn, ?string $nextDueOn): void
    {
        $task = $this->task('Water the ferns');
        if (null !== $plannedOn) {
            $task->planFor(Day::of($plannedOn));
        }
        if (null !== $dueOn) {
            $task->dueBy(Day::of($dueOn));
        }
        $task->repeat($recurrence);
        $task->complete(new \DateTimeImmutable(self::NOW));

        $next = $task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW));

        self::assertNotNull($next);
        self::assertSame([$nextPlannedOn, $nextDueOn], [Day::format($next->plannedOn()), Day::format($next->dueOn())]);
    }

    /** @return iterable<array{?string, ?string, Recurrence, ?string, ?string}> */
    public static function occurrences(): iterable
    {
        $weekly = new Recurrence(1, RecurrenceUnit::Week);

        yield 'planned only' => ['2026-10-06', null, $weekly, '2026-10-13', null];
        yield 'due only' => [null, '2026-10-08', new Recurrence(1, RecurrenceUnit::Month), null, '2026-11-08'];
        yield 'planned and due keep their gap' => ['2026-10-06', '2026-10-09', $weekly, '2026-10-13', '2026-10-16'];
        yield 'no date starts from today' => [null, null, new Recurrence(2, RecurrenceUnit::Week), '2026-10-20', null];
        yield 'overdue anchor is advanced past today' => ['2026-09-01', '2026-09-03', $weekly, '2026-10-13', '2026-10-15'];
        yield 'anchor on today moves to the next step' => ['2026-10-06', null, new Recurrence(1, RecurrenceUnit::Day), '2026-10-07', null];
        yield 'future anchor moves one step' => ['2026-10-20', null, $weekly, '2026-10-27', null];
        yield 'month end is clamped' => ['2026-10-31', null, new Recurrence(1, RecurrenceUnit::Month), '2026-11-30', null];
    }

    public function testTheNextOccurrenceCarriesTheSeries(): void
    {
        $owner = $this->user('louis@example.com');
        $project = Project::create($owner, 'Home', ProjectColor::Moss, new \DateTimeImmutable(self::NOW), 0);
        $task = Task::create($owner, 'Water the ferns', new \DateTimeImmutable('2026-09-01 09:00'));
        $task->describe('The big one too');
        $task->fileUnder($project);
        $task->classify(Quadrant::Schedule, 4);
        $task->repeat(new Recurrence(1, RecurrenceUnit::Week));
        $task->complete(new \DateTimeImmutable(self::NOW));

        $next = $task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW));

        self::assertNotNull($next);
        self::assertNotEquals($task->id(), $next->id());
        self::assertSame([$owner, 'Water the ferns', 'The big one too', $project, Quadrant::Schedule, false], [$next->owner(), $next->title(), $next->notes(), $next->project(), $next->quadrant(), $next->isDone()]);
        self::assertEquals(new \DateTimeImmutable(self::NOW), $next->createdAt());
        self::assertEquals(new Recurrence(1, RecurrenceUnit::Week), $next->recurrence());
        self::assertNull($task->recurrence());
        self::assertNull($task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW)));
    }

    #[DataProvider('estimates')]
    public function testEstimateIsOneOfTheChips(?int $minutes): void
    {
        $task = $this->task('Vet');
        $task->complete(new \DateTimeImmutable(self::NOW));

        $task->estimate($minutes);

        self::assertSame($minutes, $task->estimateMinutes());
    }

    /** @return iterable<array{?int}> */
    public static function estimates(): iterable
    {
        foreach ([null, 5, 15, 30, 60, 120, 240] as $minutes) {
            yield [$minutes];
        }
    }

    #[DataProvider('unknownEstimates')]
    public function testAnUnknownEstimateIsRefused(int $minutes): void
    {
        $this->expectExceptionObject(new UnknownEstimate($minutes));

        $this->task('Vet')->estimate($minutes);
    }

    /** @return iterable<array{int}> */
    public static function unknownEstimates(): iterable
    {
        foreach ([0, -5, 1, 25, 45, 241] as $minutes) {
            yield [$minutes];
        }
    }

    public function testTheNextOccurrenceKeepsTheEstimates(): void
    {
        $task = Task::create($this->user('louis@example.com'), 'Clean', new \DateTimeImmutable('2026-09-01 09:00'));
        $task->repeat(new Recurrence(1, RecurrenceUnit::Week));
        $task->estimate(60);
        $sub = $task->addSubtask('Kitchen', new \DateTimeImmutable(self::NOW));
        $sub->estimate(15);
        $sub->complete(new \DateTimeImmutable(self::NOW));

        $next = $task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW));

        self::assertNotNull($next);
        self::assertSame(60, $next->estimateMinutes());
        self::assertSame([15], array_map(static fn (Task $subtask): ?int => $subtask->estimateMinutes(), $next->subtasks()));
    }

    /** @param list<string> $expected */
    #[DataProvider('monthEndSeries')]
    public function testASeriesKeepsItsDayThroughShortMonths(string $start, RecurrenceUnit $unit, array $expected): void
    {
        $task = $this->repeating($start, null, $unit);
        $days = [];
        foreach ($expected as $ignored) {
            $task = $this->completedOn($task, $task->plannedOn() ?? Day::of($start));
            $days[] = Day::format($task->plannedOn());
        }

        self::assertSame($expected, $days);
    }

    /** @return iterable<array{string, RecurrenceUnit, list<string>}> */
    public static function monthEndSeries(): iterable
    {
        yield 'the 31st' => ['2027-01-31', RecurrenceUnit::Month, ['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']];
        yield 'the 29th' => ['2027-01-29', RecurrenceUnit::Month, ['2027-02-28', '2027-03-29']];
        yield 'the 30th in a leap year' => ['2028-01-30', RecurrenceUnit::Month, ['2028-02-29', '2028-03-30']];
        yield 'the leap day every year' => ['2028-02-29', RecurrenceUnit::Year, ['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']];
    }

    public function testSkippingAShortMonthKeepsTheDay(): void
    {
        $next = $this->completedOn($this->repeating('2027-01-31'), Day::of('2027-03-05'));

        self::assertSame('2027-03-31', Day::format($next->plannedOn()));
    }

    public function testADeadlineAloneKeepsItsDay(): void
    {
        $task = $this->repeating(null, '2027-01-31');
        $february = $this->completedOn($task, Day::of('2027-01-31'));
        $march = $this->completedOn($february, Day::of('2027-02-28'));

        self::assertSame([null, '2027-03-31'], [Day::format($march->plannedOn()), Day::format($march->dueOn())]);
    }

    public function testATaskWithoutADateKeepsTheDayItWasCompleted(): void
    {
        $february = $this->completedOn($this->repeating(null), Day::of('2027-01-31'));
        $march = $this->completedOn($february, Day::of('2027-02-28'));

        self::assertSame('2027-03-31', Day::format($march->plannedOn()));
    }

    public function testTheDeadlineKeepsItsGapWithThePlannedDay(): void
    {
        $february = $this->completedOn($this->repeating('2027-01-31', '2027-02-02'), Day::of('2027-01-31'));
        $march = $this->completedOn($february, Day::of('2027-02-28'));

        self::assertSame(['2027-03-31', '2027-04-02'], [Day::format($march->plannedOn()), Day::format($march->dueOn())]);
    }

    /**
     * @param \Closure(Task): void $change
     */
    #[DataProvider('changes')]
    public function testWhichChangesKeepTheDayOfTheSeries(?string $planned, ?string $due, \Closure $change, string $expected): void
    {
        $start = $this->repeating(null === $planned ? null : '2027-01-31', null === $planned ? '2027-01-31' : null);
        $task = $this->completedOn($start, Day::of('2027-01-31'));
        if (null !== $planned && null !== $due) {
            $task->dueBy(Day::of($due));
        }

        $change($task);
        $next = $this->completedOn($task, Day::of('2027-02-01'));

        self::assertSame($expected, Day::format($next->plannedOn() ?? $next->dueOn()));
    }

    /** @return iterable<string, array{?string, ?string, \Closure(Task): void, string}> */
    public static function changes(): iterable
    {
        $plan = static fn (string $day): \Closure => static function (Task $task) use ($day): void { $task->planFor(Day::of($day)); };
        $due = static fn (string $day): \Closure => static function (Task $task) use ($day): void { $task->dueBy(Day::of($day)); };
        $every = static fn (RecurrenceUnit ...$units): \Closure => static function (Task $task) use ($units): void {
            foreach ($units as $unit) {
                $task->repeat(new Recurrence(1, $unit));
            }
        };

        yield 'planned on another day' => ['planned', null, $plan('2027-02-15'), '2027-03-15'];
        yield 'planned on the same day' => ['planned', null, $plan('2027-02-28'), '2027-03-31'];
        yield 'deadline added to a planned task' => ['planned', null, $due('2027-03-02'), '2027-03-31'];
        yield 'deadline of a planned task removed' => ['planned', '2027-03-02', static function (Task $task): void { $task->clearDeadline(); }, '2027-03-31'];
        yield 'unplanned, the deadline takes over' => ['planned', '2027-02-15', static function (Task $task): void { $task->unplan(); }, '2027-03-15'];
        yield 'deadline alone moved' => [null, null, $due('2027-02-15'), '2027-03-15'];
        yield 'deadline alone saved again' => [null, null, $due('2027-02-28'), '2027-03-31'];
        yield 'deadline alone removed then set' => [null, null, static function (Task $task): void {
            $task->clearDeadline();
            $task->dueBy(Day::of('2027-02-28'));
        }, '2027-03-28'];
        yield 'another interval' => ['planned', null, static function (Task $task): void { $task->repeat(new Recurrence(2, RecurrenceUnit::Month)); }, '2027-04-30'];
        yield 'months to years and back' => ['planned', null, $every(RecurrenceUnit::Year, RecurrenceUnit::Month), '2027-03-31'];
        yield 'weeks and back' => ['planned', null, $every(RecurrenceUnit::Week, RecurrenceUnit::Month), '2027-03-28'];
        yield 'days and back' => ['planned', null, $every(RecurrenceUnit::Day, RecurrenceUnit::Month), '2027-03-28'];
        yield 'never and back' => ['planned', null, static function (Task $task): void {
            $task->repeat(null);
            $task->repeat(new Recurrence(1, RecurrenceUnit::Month));
        }, '2027-03-28'];
    }

    #[DataProvider('limits')]
    public function testADayIsBetween2000And2099(string $day, bool $accepted): void
    {
        foreach (['planFor', 'dueBy'] as $method) {
            $task = $this->task('Vet');
            try {
                $task->{$method}(Day::of($day));
                self::assertTrue($accepted);
            } catch (DayOutOfRange $refusal) {
                self::assertFalse($accepted);
                self::assertEquals(new DayOutOfRange($day), $refusal);
                self::assertNull($task->plannedOn() ?? $task->dueOn());
            }
        }
    }

    /** @return iterable<array{string, bool}> */
    public static function limits(): iterable
    {
        yield ['1999-12-31', false];
        yield ['2000-01-01', true];
        yield ['2099-12-31', true];
        yield ['2100-01-01', false];
    }

    public function testADayAlreadyHeldOutOfRangeCanBeSavedAgainButNotChangedForAnother(): void
    {
        $task = $this->task('Vet');
        new \ReflectionProperty(Task::class, 'plannedOn')->setValue($task, Day::of('9999-12-31'));

        $task->planFor(Day::of('9999-12-31'));
        self::assertNull($task->addSubtask('Booklet', new \DateTimeImmutable(self::NOW))->plannedOn());
        $this->expectExceptionObject(new DayOutOfRange('9999-12-30'));
        $task->planFor(Day::of('9999-12-30'));
    }

    #[DataProvider('seriesAtTheLimit')]
    public function testASeriesEndsRatherThanLeaveTheRange(?string $plannedOn, ?string $dueOn, RecurrenceUnit $unit): void
    {
        $task = $this->task('Rent');
        foreach (['plannedOn' => $plannedOn, 'dueOn' => $dueOn] as $property => $day) {
            null === $day || new \ReflectionProperty(Task::class, $property)->setValue($task, Day::of($day));
        }
        $task->repeat(new Recurrence(1, $unit));
        $task->complete(new \DateTimeImmutable(self::NOW));

        self::assertNull($task->nextOccurrence(Day::of('2026-10-06'), new \DateTimeImmutable(self::NOW)));
        self::assertNull($task->recurrence());
    }

    /** @return iterable<array{?string, ?string, RecurrenceUnit}> */
    public static function seriesAtTheLimit(): iterable
    {
        yield 'daily from the last year there is' => ['9999-12-31', null, RecurrenceUnit::Day];
        yield 'monthly' => ['9999-12-31', null, RecurrenceUnit::Month];
        yield 'yearly' => [null, '9999-12-31', RecurrenceUnit::Year];
        yield 'deadline past the range' => ['2026-10-06', '2099-12-31', RecurrenceUnit::Week];
        yield 'deadline before the range' => ['2026-10-06', '1990-01-01', RecurrenceUnit::Week];
    }

    private function repeating(?string $plannedOn, ?string $dueOn = null, RecurrenceUnit $unit = RecurrenceUnit::Month): Task
    {
        $task = $this->task('Rent');
        null === $plannedOn || $task->planFor(Day::of($plannedOn));
        null === $dueOn || $task->dueBy(Day::of($dueOn));
        $task->repeat(new Recurrence(1, $unit));

        return $task;
    }

    private function completedOn(Task $task, \DateTimeImmutable $today): Task
    {
        $task->complete($today);
        $next = $task->nextOccurrence($today, $today);
        self::assertNotNull($next);

        return $next;
    }

    private function task(string $title): Task
    {
        return Task::create($this->user('louis@example.com'), $title, new \DateTimeImmutable(self::NOW));
    }

    private function user(string $email): User
    {
        return User::join('account', $email, 'Louis', 'Europe/Paris', new \DateTimeImmutable(self::NOW));
    }
}
