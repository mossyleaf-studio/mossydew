<?php

declare(strict_types=1);

namespace App\Domain\Planning;

interface TaskTombstoneRepository
{
    /**
     * @return list<TaskTombstone>
     */
    public function since(\DateTimeImmutable $moment): array;
}
