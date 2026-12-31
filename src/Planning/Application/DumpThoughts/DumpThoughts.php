<?php

declare(strict_types=1);

namespace App\Planning\Application\DumpThoughts;

final readonly class DumpThoughts
{
    public function __construct(public string $text)
    {
    }
}
