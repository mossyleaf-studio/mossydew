<?php

declare(strict_types=1);

namespace App\Planning\Application\RunBatch;

use App\Identity\Domain\User;

interface BatchSlot
{
    public function claim(User $owner): bool;

    public function release(User $owner): void;
}
