<?php

declare(strict_types=1);

namespace App\Domain\Planning\Exception;

use App\Domain\Shared\Exception\DomainException;

final class ImportAlreadyRunning extends DomainException
{
    public function __construct()
    {
        parent::__construct('task.import_already_running');
    }
}
