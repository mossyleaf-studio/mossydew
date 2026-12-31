<?php

declare(strict_types=1);

namespace App\Planning\Domain;

interface TaskTombstoneRepository
{
    /**
     * @return list<TaskTombstone>
     */
    public function since(\DateTimeImmutable $moment): array;
}
