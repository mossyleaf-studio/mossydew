<?php

declare(strict_types=1);

namespace App\Shared\Presentation\Api;

final class UniqueConstraints
{
    public const string GENERAL = 'conflict.general';

    public const array MESSAGES = [
        'api_token_owner_name' => 'conflict.api_token_name',
        'investigation_owner_open' => 'conflict.open_case',
        'project_owner_name' => 'conflict.project_name',
        'task_owner_external' => 'conflict.task_external_id',
    ];

    public const array REASONS = [
        'friendship_pair' => 'Accepting an invite locks both players first.',
        'goal_member_user' => 'SetGoalHandler keeps each friend once.',
        'greenhouse_pot_number' => 'Planting locks the greenhouse first.',
        'greenhouse_pot_species' => 'Planting locks the greenhouse first.',
        'specimen_owner_species' => 'Drawing a moss locks the player or the greenhouse first.',
        'unlocked_achievement_owner_rule' => 'Unlocking an achievement locks the player first.',
    ];
}
