<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Gamification;

use App\Domain\Gamification\Streak;
use App\Domain\Shared\Day;
use PHPUnit\Framework\TestCase;

final class StreakTest extends TestCase
{
    public function testFirstActivityStartsAStreak(): void
    {
        $streak = new Streak()->record(new \DateTimeImmutable('2026-10-06 21:00'));

        self::assertSame(1, $streak->current);
        self::assertSame(1, $streak->best);
        self::assertEquals(Day::of('2026-10-06'), $streak->lastActiveOn);
    }

    public function testRecordingTheSameDayTwiceChangesNothing(): void
    {
        $streak = new Streak()->record(Day::of('2026-10-06'));

        self::assertSame($streak, $streak->record(Day::of('2026-10-06')));
        self::assertSame($streak, $streak->record(Day::of('2026-10-05')));
    }

    public function testConsecutiveDaysGrowTheStreak(): void
    {
        $streak = $this->activeOn('2026-10-04', '2026-10-05', '2026-10-06');

        self::assertSame(3, $streak->current);
        self::assertSame(3, $streak->best);
    }

    public function testAGapRestartsTheStreakButKeepsTheBest(): void
    {
        $streak = $this->activeOn('2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05');

        self::assertSame(1, $streak->current);
        self::assertSame(3, $streak->best);

        $streak = $streak->record(Day::of('2026-10-06'));
        self::assertSame(2, $streak->current);
        self::assertSame(3, $streak->best);
    }

    public function testAsOfKeepsTheStreakUntilADayIsMissed(): void
    {
        $streak = $this->activeOn('2026-10-04', '2026-10-05');

        self::assertSame(2, $streak->asOf(Day::of('2026-10-05')));
        self::assertSame(2, $streak->asOf(Day::of('2026-10-06')));
        self::assertSame(0, $streak->asOf(Day::of('2026-10-07')));
        self::assertSame(0, new Streak()->asOf(Day::of('2026-10-07')));
    }

    public function testRestDaysKeepTheStreakWithoutCountingThem(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-02', '2026-12-05');

        self::assertSame([3, 3], [$streak->current, $streak->best]);
        self::assertEquals(Day::of('2026-12-03'), $streak->restedBefore);
        self::assertEquals(Day::of('2026-12-04'), $streak->restedOn);
    }

    public function testAThirdRestDayInSevenDaysRestarts(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-02', '2026-12-05', '2026-12-07');

        self::assertSame([1, 3], [$streak->current, $streak->best]);
        self::assertNull($streak->restedBefore);
        self::assertNull($streak->restedOn);
        self::assertEquals(Day::of('2026-12-07'), $streak->lastActiveOn);
    }

    public function testARestDaySevenDaysAfterTheFirstIsForgiven(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11');

        self::assertSame(8, $streak->current);
        self::assertEquals(Day::of('2026-12-04'), $streak->restedBefore);
        self::assertEquals(Day::of('2026-12-10'), $streak->restedOn);
    }

    public function testThreeMissedDaysInARowRestart(): void
    {
        self::assertSame(1, $this->restingOn('2026-12-01', '2026-12-05')->current);
    }

    public function testTheRestWindowSpansMonths(): void
    {
        $streak = $this->restingOn('2026-11-28', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-06');
        self::assertSame([1, 5], [$streak->current, $streak->best]);

        self::assertSame(7, $this->restingOn('2026-11-28', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07')->current);
    }

    public function testRestDaysSpanTheNewYear(): void
    {
        self::assertSame(2, $this->restingOn('2026-12-30', '2027-01-02')->current);
    }

    public function testTheShownStreakForgivesRestDaysUpToTheLimit(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-02', '2026-12-05');
        self::assertSame([3, 3, 0], [$streak->asOf(Day::of('2026-12-05'), true), $streak->asOf(Day::of('2026-12-06'), true), $streak->asOf(Day::of('2026-12-07'), true)]);

        $fresh = $this->restingOn('2026-12-04', '2026-12-05');
        self::assertSame([2, 2, 0], [$fresh->asOf(Day::of('2026-12-07'), true), $fresh->asOf(Day::of('2026-12-08'), true), $fresh->asOf(Day::of('2026-12-09'), true)]);
    }

    public function testRecordingTheSameOrAnEarlierDayWithRestDaysChangesNothing(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-03');

        self::assertSame($streak, $streak->record(Day::of('2026-12-03'), true));
        self::assertSame($streak, $streak->record(Day::of('2026-12-02'), true));
    }

    public function testSwitchingRestDaysOffAppliesTheStrictRule(): void
    {
        $streak = $this->restingOn('2026-12-01', '2026-12-02', '2026-12-05')->record(Day::of('2026-12-07'));

        self::assertSame([1, 3], [$streak->current, $streak->best]);
    }

    public function testAOneDayGapIsShownOnlyWithRestDays(): void
    {
        $streak = $this->activeOn('2026-12-01', '2026-12-02');

        self::assertSame(0, $streak->asOf(Day::of('2026-12-04')));
        self::assertSame(2, $streak->asOf(Day::of('2026-12-04'), true));
    }

    public function testAStreakRestartedWithoutRestDaysIsNotRestored(): void
    {
        $streak = $this->activeOn('2026-12-01', '2026-12-02', '2026-12-04');

        self::assertSame(1, $streak->asOf(Day::of('2026-12-05'), true));
        self::assertSame(2, $streak->record(Day::of('2026-12-05'), true)->current);
    }

    public function testANewStreakHasNoRestDays(): void
    {
        $streak = new Streak();

        self::assertNull($streak->restedBefore);
        self::assertNull($streak->restedOn);
    }

    private function restingOn(string ...$days): Streak
    {
        $streak = new Streak();
        foreach ($days as $day) {
            $streak = $streak->record(Day::of($day), true);
        }

        return $streak;
    }

    private function activeOn(string ...$days): Streak
    {
        $streak = new Streak();
        foreach ($days as $day) {
            $streak = $streak->record(Day::of($day));
        }

        return $streak;
    }
}
