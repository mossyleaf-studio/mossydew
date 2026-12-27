<?php

declare(strict_types=1);

namespace App\Domain\Planning\Exception;

final class RevisionWithoutExternalId extends InvalidTask
{
    public function __construct()
    {
        parent::__construct('task.revision_without_external_id');
    }
}
