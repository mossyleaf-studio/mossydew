<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\ProjectView;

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
