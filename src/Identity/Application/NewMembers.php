<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\User;

interface NewMembers
{
    public function joined(User $user): void;
}
