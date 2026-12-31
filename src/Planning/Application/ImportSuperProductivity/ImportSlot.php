<?php

declare(strict_types=1);

namespace App\Planning\Application\ImportSuperProductivity;

use App\Identity\Domain\User;

interface ImportSlot
{
    public function claim(User $owner): bool;
}
