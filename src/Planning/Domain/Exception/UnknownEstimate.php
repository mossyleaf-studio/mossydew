<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class UnknownEstimate extends InvalidTask
{
    public function __construct(int $minutes)
    {
        parent::__construct('task.unknown_estimate', ['minutes' => $minutes]);
    }
}
