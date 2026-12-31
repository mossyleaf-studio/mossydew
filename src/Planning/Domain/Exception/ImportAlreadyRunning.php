<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

use App\Shared\Domain\Exception\DomainException;

final class ImportAlreadyRunning extends DomainException
{
    public function __construct()
    {
        parent::__construct('task.import_already_running');
    }
}
