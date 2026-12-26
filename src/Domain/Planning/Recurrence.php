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
        $next = $anchor;
        do {
            $next = $this->next($next, $dayOfMonth);
        } while ($next <= $today);

        return $next;
    }

    public function next(\DateTimeImmutable $day, ?int $dayOfMonth = null): \DateTimeImmutable
    {
        $day = Day::normalize($day);
        $dayOfMonth ??= (int) $day->format('j');

        return match ($this->unit) {
            RecurrenceUnit::Day => $day->modify(\sprintf('+%d days', $this->interval)),
            RecurrenceUnit::Week => $day->modify(\sprintf('+%d days', 7 * $this->interval)),
            RecurrenceUnit::Month => self::addMonths($day, $this->interval, $dayOfMonth),
            RecurrenceUnit::Year => self::addMonths($day, 12 * $this->interval, $dayOfMonth),
        };
    }

    private static function addMonths(\DateTimeImmutable $day, int $months, int $dayOfMonth): \DateTimeImmutable
    {
        $target = (int) $day->format('Y') * 12 + (int) $day->format('n') - 1 + $months;
        $firstOfMonth = Day::of(\sprintf('%04d-%02d-01', intdiv($target, 12), $target % 12 + 1));

        return Day::of(\sprintf('%s-%02d', $firstOfMonth->format('Y-m'), min($dayOfMonth, (int) $firstOfMonth->format('t'))));
    }
}
