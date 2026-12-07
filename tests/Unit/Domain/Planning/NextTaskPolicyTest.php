<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Planning;

use App\Domain\Identity\User;
use App\Domain\Planning\NextSuggestion;
use App\Domain\Planning\NextTaskPolicy;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Task;
use App\Domain\Shared\Day;
use PHPUnit\Framework\TestCase;

final class NextTaskPolicyTest extends TestCase
{
    private User $owner;

    protected function setUp(): void
    {
        $this->owner = User::join('account', 'louis@example.com', 'Louis', 'Europe/Paris', $this->now());
    }

    public function testDueTodayAndOverdueComeFirst(): void
    {
        $water = $this->task('Water', quadrant: Quadrant::DoFirst);
        $started = $this->started('Started');
        $dueToday = $this->task('Due today', '2026-10-06');
        $overdue = $this->task('Overdue', '2026-10-01');
        $tomorrow = $this->task('Tomorrow', '2026-10-07');

        $suggestions = $this->suggest([$water, $started, $dueToday, $overdue, $tomorrow]);

        self::assertSame([
            ['Due today', 'due', '2026-10-06'],
            ['Overdue', 'due', '2026-10-01'],
            ['Ink', 'started', null],
            ['Water', 'do_first', null],
            ['Tomorrow', 'unsorted', '2026-10-07'],
        ], self::shape($suggestions));
    }

    public function testAStartedTaskComesBeforeWater(): void
    {
        $water = $this->task('Water', quadrant: Quadrant::DoFirst);

        self::assertSame([['Ink', 'started', null], ['Water', 'do_first', null]], self::shape($this->suggest([$water, $this->started('Started')])));
    }

    public function testWithoutDeadlinesOrProgressTheQuadrantDecides(): void
    {
        $open = [
            $this->task('Compost', quadrant: Quadrant::Eliminate),
            $this->task('Trim', quadrant: Quadrant::Delegate),
            $this->task('Unsorted'),
            $this->task('Plant', quadrant: Quadrant::Schedule),
            $this->task('Water', quadrant: Quadrant::DoFirst),
        ];

        self::assertSame([
            ['Water', 'do_first', null],
            ['Plant', 'schedule', null],
            ['Unsorted', 'unsorted', null],
            ['Trim', 'delegate', null],
            ['Compost', 'eliminate', null],
        ], self::shape($this->suggest($open)));
    }

    public function testTiesKeepTheInputOrder(): void
    {
        $open = [$this->task('Plant B', quadrant: Quadrant::Schedule), $this->task('Plant A', quadrant: Quadrant::Schedule)];

        self::assertSame(['Plant B', 'Plant A'], array_column(self::shape($this->suggest($open)), 0));
    }

    public function testAParentIsSuggestedAsItsFirstOpenSubtask(): void
    {
        $parent = $this->task('Drawing', '2026-10-06');
        $sketch = $parent->addSubtask('Sketch', $this->now());
        $parent->addSubtask('Ink', $this->now());
        $parent->addSubtask('Colour', $this->now());
        $sketch->complete($this->now());

        self::assertSame([['Ink', 'due', '2026-10-06']], self::shape($this->suggest([$parent])));
    }

    public function testSubtasksCoveredByTheirParentAreNotSuggestedTwice(): void
    {
        $parent = $this->task('Drawing', quadrant: Quadrant::DoFirst);
        $sketch = $parent->addSubtask('Sketch', $this->now());

        self::assertSame([['Sketch', 'do_first', null]], self::shape($this->suggest([$parent, $sketch])));

        $loner = $this->task('Other')->addSubtask('Lone step', $this->now());
        $loner->dueBy(Day::of('2026-10-06'));

        self::assertSame([['Lone step', 'due', '2026-10-06']], self::shape($this->suggest([$loner])));
    }

    public function testOnALowEnergyDayDueStaysFirstThenSmallThenTheUsualOrder(): void
    {
        self::assertSame([
            ['Due big', 'due', '2026-10-06'],
            ['Water small', 'small', null],
            ['Compost small', 'small', null],
            ['Water big', 'do_first', null],
            ['Plant', 'schedule', null],
            ['Unsorted', 'unsorted', null],
        ], self::shape($this->suggest($this->mixedDay(), true)));
    }

    public function testOnALowEnergyDayAStepIsSmall(): void
    {
        $drawing = $this->task('Drawing', quadrant: Quadrant::Schedule);
        $drawing->addSubtask('Sketch', $this->now());
        $loner = $this->task('Other')->addSubtask('Lone step', $this->now());
        $water = $this->task('Water', quadrant: Quadrant::DoFirst, minutes: 60);

        self::assertSame([
            ['Sketch', 'small', null],
            ['Lone step', 'small', null],
            ['Water', 'do_first', null],
        ], self::shape($this->suggest([$water, $drawing, $loner], true)));
    }

    public function testWithoutTheFlagSmallTasksKeepTheUsualOrder(): void
    {
        $expected = [
            ['Due big', 'due', '2026-10-06'],
            ['Water big', 'do_first', null],
            ['Water small', 'do_first', null],
            ['Plant', 'schedule', null],
            ['Unsorted', 'unsorted', null],
            ['Compost small', 'eliminate', null],
        ];

        self::assertSame($expected, self::shape($this->suggest($this->mixedDay())));
        self::assertSame($expected, self::shape($this->suggest($this->mixedDay(), false)));
    }

    public function testNoTasksNoSuggestions(): void
    {
        self::assertSame([], $this->suggest([]));
    }

    /**
     * @param list<Task> $open
     *
     * @return list<NextSuggestion>
     */
    private function suggest(array $open, bool $lowEnergy = false): array
    {
        return (new NextTaskPolicy())->suggest($open, Day::of('2026-10-06'), $lowEnergy);
    }

    /**
     * @return list<Task>
     */
    private function mixedDay(): array
    {
        return [
            $this->task('Compost small', quadrant: Quadrant::Eliminate, minutes: 15),
            $this->task('Water big', quadrant: Quadrant::DoFirst, minutes: 60),
            $this->task('Due big', '2026-10-06', minutes: 120),
            $this->task('Water small', quadrant: Quadrant::DoFirst, minutes: 5),
            $this->task('Plant', quadrant: Quadrant::Schedule, minutes: 30),
            $this->task('Unsorted'),
        ];
    }

    /**
     * @param list<NextSuggestion> $suggestions
     *
     * @return list<array{string, string, ?string}>
     */
    private static function shape(array $suggestions): array
    {
        return array_map(static fn (NextSuggestion $suggestion): array => [$suggestion->task->title(), $suggestion->reason->value, Day::format($suggestion->dueOn)], $suggestions);
    }

    private function task(string $title, ?string $due = null, ?Quadrant $quadrant = null, ?int $minutes = null): Task
    {
        $task = Task::create($this->owner, $title, $this->now());
        if (null !== $due) {
            $task->dueBy(Day::of($due));
        }
        if (null !== $quadrant) {
            $task->classify($quadrant, 0);
        }
        if (null !== $minutes) {
            $task->estimate($minutes);
        }

        return $task;
    }

    private function started(string $title): Task
    {
        $task = $this->task($title);
        $sketch = $task->addSubtask('Sketch', $this->now());
        $task->addSubtask('Ink', $this->now());
        $sketch->complete($this->now());

        return $task;
    }

    private function now(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('2026-10-06 09:00:00');
    }
}
