<?php

declare(strict_types=1);

namespace App\Shared\Presentation\Api;

use App\Shared\Domain\Day;

final class DayParameter
{
    public static function of(?string $day): ?\DateTimeImmutable
    {
        return null === $day || '' === $day ? null : Day::of($day);
    }
}
