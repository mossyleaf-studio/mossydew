<?php

declare(strict_types=1);

namespace App\Application\Planning\RunBatch;

use App\Domain\Identity\User;

interface BatchSlot
{
    public function claim(User $owner): bool;

    public function release(User $owner): void;
}
