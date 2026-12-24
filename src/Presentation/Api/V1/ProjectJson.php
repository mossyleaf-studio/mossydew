<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Planning\ProjectView;

final class ProjectJson
{
    /**
     * @return array{id: string, name: string, color: string}
     */
    public static function of(ProjectView $project): array
    {
        return ['id' => $project->id, 'name' => $project->name, 'color' => $project->color];
    }
}
