<?php

declare(strict_types=1);

namespace App\Domain\Planning;

use App\Domain\Planning\Exception\InvalidRecurrence;
use App\Domain\Shared\Day;

final readonly class Recurrence
{
    public const int MIN_INTERVAL = 1;
    public const int MAX_INTERVAL = 365;

    public function __construct(
        public int $interval,
        public RecurrenceUnit $unit,
    ) {
        if ($interval < self::MIN_INTERVAL || $interval > self::MAX_INTERVAL) {
            throw new InvalidRecurrence($interval);
        }
    }

    public function keepsDayOfMonth(): bool
    {
        return RecurrenceUnit::Month === $this->unit || RecurrenceUnit::Year === $this->unit;
    }

    public function nextAfter(\DateTimeImmutable $anchor, \DateTimeImmutable $today, int $dayOfMonth): \DateTimeImmutable
    {
        $anchor = Day::normalize($anchor);
        if (!$this->keepsDayOfMonth()) {
            $step = (RecurrenceUnit::Week === $this->unit ? 7 : 1) * $this->interval;
            $steps = intdiv(max(0, Day::daysBetween($anchor, $today)), $step) + 1;

            return $anchor->modify(\sprintf('+%d days', $steps * $step));
        }

        $step = (RecurrenceUnit::Year === $this->unit ? 12 : 1) * $this->interval;
        $months = max(1, intdiv(max(0, self::monthsOf($today) - self::monthsOf($anchor)), $step)) * $step;
        $next = self::addMonths($anchor, $months, $dayOfMonth);

        return $next > $today ? $next : self::addMonths($anchor, $months + $step, $dayOfMonth);
    }

    private static function addMonths(\DateTimeImmutable $day, int $months, int $dayOfMonth): \DateTimeImmutable
    {
        $target = self::monthsOf($day) + $months;
        $firstOfMonth = $day->setDate(intdiv($target, 12), $target % 12 + 1, 1);

        return $firstOfMonth->setDate(intdiv($target, 12), $target % 12 + 1, min($dayOfMonth, (int) $firstOfMonth->format('t')));
    }

    private static function monthsOf(\DateTimeImmutable $day): int
    {
        return (int) $day->format('Y') * 12 + (int) $day->format('n') - 1;
    }
}
