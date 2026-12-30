<?php

declare(strict_types=1);

namespace App\Identity\Domain;

enum Design: string
{
    case Classic = 'classic';
    case Cozy = 'cozy';
}
