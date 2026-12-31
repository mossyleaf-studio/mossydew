<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

use App\Shared\Domain\Exception\DomainException;

final class BatchAlreadyRunning extends DomainException
{
    public function __construct()
    {
        parent::__construct('task.batch_already_running');
    }
}
