<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class MissingPlanDate extends InvalidTask
{
    public function __construct()
    {
        parent::__construct('task.missing_plan_date');
    }
}
