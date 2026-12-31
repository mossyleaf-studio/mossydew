<?php

declare(strict_types=1);

namespace App\Planning\Domain\Exception;

final class EmptyProjectName extends InvalidProject
{
    public function __construct()
    {
        parent::__construct('project.empty_name');
    }
}
