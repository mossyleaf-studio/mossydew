<?php

declare(strict_types=1);

namespace App\Domain\Shared;

use App\Domain\Shared\Exception\DayOutOfRange;
use App\Domain\Shared\Exception\InvalidDay;

final class Day
{
    public const string FORMAT = 'Y-m-d';
    public const string FIRST = '2000-01-01';
    public const string LAST = '2099-12-31';

    public static function of(string $day): \DateTimeImmutable
    {
        $parsed = str_contains($day, "\0") ? false : \DateTimeImmutable::createFromFormat('!'.self::FORMAT, $day, new \DateTimeZone('UTC'));
        if (false === $parsed || $parsed->format(self::FORMAT) !== $day) {
            throw new InvalidDay($day);
        }

        return $parsed;
    }

    public static function at(\DateTimeImmutable $instant, \DateTimeZone $zone): \DateTimeImmutable
    {
        $day = $instant->setTimezone($zone)->format(self::FORMAT);
        if (\strlen($day) !== \strlen(self::LAST)) {
            throw new DayOutOfRange($day);
        }

        return self::of($day);
    }

    public static function normalize(\DateTimeImmutable $day): \DateTimeImmutable
    {
        return self::of($day->format(self::FORMAT));
    }

    public static function isAccepted(\DateTimeImmutable $day): bool
    {
        return $day >= self::of(self::FIRST) && $day <= self::of(self::LAST);
    }

    public static function accept(\DateTimeImmutable $day, ?\DateTimeImmutable $held = null): \DateTimeImmutable
    {
        $day = self::normalize($day);
        if (!self::isAccepted($day) && self::format($day) !== self::format($held)) {
            throw new DayOutOfRange((string) self::format($day));
        }

        return $day;
    }

    public static function format(?\DateTimeImmutable $day): ?string
    {
        return $day?->format(self::FORMAT);
    }

    public static function startOf(\DateTimeImmutable $day, \DateTimeZone $zone): \DateTimeImmutable
    {
        return new \DateTimeImmutable($day->format(self::FORMAT).' 00:00:00', $zone)->setTimezone(new \DateTimeZone(date_default_timezone_get()));
    }

    public static function daysBetween(\DateTimeImmutable $from, \DateTimeImmutable $to): int
    {
        $days = self::normalize($from)->diff(self::normalize($to))->days;

        return (int) $days * ($from > $to ? -1 : 1);
    }
}
