<?php

declare(strict_types=1);

namespace App\Application\Planning\DumpThoughts;

final readonly class DumpThoughts
{
    public function __construct(public string $text)
    {
    }
}
