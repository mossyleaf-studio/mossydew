<?php

declare(strict_types=1);

namespace App\Application\Planning\ImportSuperProductivity;

use App\Domain\Identity\User;

interface ImportSlot
{
    public function claim(User $owner): bool;
}
