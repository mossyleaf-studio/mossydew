<?php

declare(strict_types=1);

require __DIR__.'/bootstrap.php';

use App\Domain\Identity\User;
use App\Domain\Planning\Recurrence;
use App\Domain\Planning\RecurrenceUnit;
use App\Domain\Planning\Task;

const KNOWN = [];

$utc = new DateTimeZone('UTC');
$user = User::join('formal', 'formal@mossydew.test', 'Louis', 'Europe/Paris', new DateTimeImmutable());

$stepsAfter = static function (DateTimeImmutable $anchor, int $interval, RecurrenceUnit $unit, int $steps): DateTimeImmutable {
    if (in_array($unit, [RecurrenceUnit::Day, RecurrenceUnit::Week], true)) {
        return $anchor->modify(sprintf('+%d days', $steps * $interval * (RecurrenceUnit::Week === $unit ? 7 : 1)));
    }
    $first = $anchor->modify('first day of this month')->modify(sprintf('+%d months', $steps * $interval * (RecurrenceUnit::Year === $unit ? 12 : 1)));

    return $first->modify(sprintf('+%d days', min((int) $anchor->format('j'), (int) $first->format('t')) - 1));
};

$broken = [];
$cases = 0;
$check = static function (string $promise, bool $kept, Closure $story) use (&$broken): void {
    if (!$kept) {
        $broken[$promise] ??= [0, $story()];
        ++$broken[$promise][0];
    }
};

for ($anchor = new DateTimeImmutable('2027-12-25', $utc); $anchor < new DateTimeImmutable('2028-03-05', $utc); $anchor = $anchor->modify('+1 day')) {
    foreach (RecurrenceUnit::cases() as $unit) {
        foreach ([1, 2, 3, 11, 12, 365] as $interval) {
            foreach ([-30, -1, 0, 1, 2, 7, 28, 29, 30, 31, 33, 60, 91, 400] as $late) {
                foreach ([[true, false, 0], [false, true, 0], [true, true, 0], [true, true, 3], [true, true, -3]] as [$planned, $due, $gap]) {
                    ++$cases;
                    $today = $anchor->modify(sprintf('%+d days', $late));
                    $task = Task::create($user, 'Rent', $anchor);
                    $planned && $task->planFor($anchor);
                    $due && $task->dueBy($anchor->modify(sprintf('%+d days', $gap)));
                    $task->repeat(new Recurrence($interval, $unit));
                    $task->complete($today);
                    $next = $task->nextOccurrence($today, $today);
                    $steps = 1;
                    while ($stepsAfter($anchor, $interval, $unit, $steps) <= $today) {
                        ++$steps;
                    }
                    $expected = $stepsAfter($anchor, $interval, $unit, $steps);
                    $deadline = $due ? $expected->modify(sprintf('%+d days', $planned ? $gap : 0)) : $expected;
                    $story = static fn (): string => sprintf('every %d %s from %s, completed on %s: next on %s', $interval, $unit->value, $anchor->format('Y-m-d'), $today->format('Y-m-d'), ($planned ? $next?->plannedOn() : $next?->dueOn())?->format('Y-m-d') ?? 'no day');
                    $ends = max($expected, $deadline) > new DateTimeImmutable('2099-12-31', $utc);
                    $check('a series ends only past 2099', $ends === (null === $next) && (!$ends || null === $task->recurrence()), $story);
                    if (null === $next) {
                        continue;
                    }
                    $day = $planned ? $next->plannedOn() : $next->dueOn();
                    $monthly = in_array($unit, [RecurrenceUnit::Month, RecurrenceUnit::Year], true);
                    $check('the next one is after today', $day > $today, $story);
                    $check('no step is skipped or added', $monthly ? $day?->format('Y-m') === $expected->format('Y-m') : $day == $expected, $story);
                    $monthly && $check('the day of the month is kept', $day == $expected, $story);
                    $check('the deadline keeps its gap with the planned day', !($planned && $due) || $next->dueOn() == $next->plannedOn()->modify(sprintf('%+d days', $gap)), $story);
                    $check('a day is only set where there was one', $planned === (null !== $next->plannedOn()) && $due === (null !== $next->dueOn()), $story);
                    $check('only the open occurrence goes on repeating', null === $task->recurrence() && $interval === $next->recurrence()?->interval && $unit === $next->recurrence()->unit, $story);
                }
            }
        }
    }
}

$failures = 0;
foreach (['a series ends only past 2099', 'the next one is after today', 'no step is skipped or added', 'the day of the month is kept', 'the deadline keeps its gap with the planned day', 'a day is only set where there was one', 'only the open occurrence goes on repeating'] as $promise) {
    $known = KNOWN[$promise] ?? null;
    $asExpected = isset($broken[$promise]) === (null !== $known);
    $failures += $asExpected ? 0 : 1;
    printf("%-5s %s%s\n", $asExpected ? (null === $known ? 'ok' : 'KNOWN') : 'FAIL', $promise, match (true) {
        isset($broken[$promise]) => sprintf(": wrong in %d of %d cases%s\n      e.g. %s", $broken[$promise][0], $cases, null === $known ? '' : ', known bug '.$known, $broken[$promise][1]),
        null !== $known => sprintf(": right in every case now. Is bug %s fixed? Then take it off KNOWN.", $known),
        default => sprintf(' (%d cases)', $cases),
    });
}
exit(0 === $failures ? 0 : 1);
