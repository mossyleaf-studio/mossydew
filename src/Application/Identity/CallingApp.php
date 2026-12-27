<?php

declare(strict_types=1);

namespace App\Application\Identity;

interface CallingApp
{
    public function externalIdPrefix(): string;
}
