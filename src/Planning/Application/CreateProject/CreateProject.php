<?php

declare(strict_types=1);

namespace App\Planning\Application\CreateProject;

use App\Planning\Domain\ProjectColor;

final readonly class CreateProject
{
    public function __construct(
        public string $name,
        public ProjectColor $color,
    ) {
    }
}
