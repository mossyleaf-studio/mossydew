<?php

declare(strict_types=1);

namespace App\Planning\Application;

use App\Identity\Domain\User;

interface OwnerLock
{
    public function take(User $owner): void;
}
