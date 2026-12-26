<?php

declare(strict_types=1);

namespace App\Domain\Planning;

use App\Domain\Shared\Day;

final class EarlierSpread
{
    public const int PER_DAY = 3;

    public static function dayFor(int $position, \DateTimeImmutable $today, ?\DateTimeImmutable $dueOn): \DateTimeImmutable
    {
        $slot = Day::normalize($today)->modify(\sprintf('+%d days', 1 + intdiv($position, self::PER_DAY)));

        return null !== $dueOn && $dueOn < $slot && Day::isAccepted($dueOn) ? $dueOn : $slot;
    }
}
