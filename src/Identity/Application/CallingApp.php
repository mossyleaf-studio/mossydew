<?php

declare(strict_types=1);

namespace App\Identity\Application;

interface CallingApp
{
    public function externalIdPrefix(): string;
}
