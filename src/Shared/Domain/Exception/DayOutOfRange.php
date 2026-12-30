<?php

declare(strict_types=1);

namespace App\Shared\Domain\Exception;

use App\Shared\Domain\Day;

final class DayOutOfRange extends DomainException
{
    public function __construct(string $day)
    {
        parent::__construct('shared.day_out_of_range', ['day' => $day, 'first' => Day::FIRST, 'last' => Day::LAST]);
    }
}
