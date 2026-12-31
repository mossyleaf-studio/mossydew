<?php

declare(strict_types=1);

namespace App\Planning\Application\ImportSuperProductivity;

final readonly class ImportSuperProductivity
{
    /**
     * @param \Closure(): SuperProductivityBackup $backup
     */
    public function __construct(public \Closure $backup)
    {
    }
}
