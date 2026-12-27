<?php

declare(strict_types=1);

namespace App\Domain\Planning\Exception;

use App\Domain\Shared\Exception\DomainException;

final class BatchAlreadyRunning extends DomainException
{
    public function __construct()
    {
        parent::__construct('task.batch_already_running');
    }
}
