<?php

declare(strict_types=1);

namespace App\Domain\Shared\Exception;

use App\Domain\Shared\Day;

final class DayOutOfRange extends DomainException
{
    public function __construct(string $day)
    {
        parent::__construct('shared.day_out_of_range', ['day' => $day, 'first' => Day::FIRST, 'last' => Day::LAST]);
    }
}
