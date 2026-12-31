<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Domain\Project;
use App\Planning\Domain\ProjectColor;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class ProjectPayload
{
    public function __construct(
        #[Assert\NotBlank(message: 'name.required')]
        #[Assert\Length(max: Project::MAX_NAME_LENGTH, maxMessage: 'name.too_long')]
        public string $name = '',
        public ProjectColor $color = ProjectColor::Honey,
    ) {
    }
}
