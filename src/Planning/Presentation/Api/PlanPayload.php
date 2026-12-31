<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Domain\PlanShortcut;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class PlanPayload
{
    public function __construct(
        public PlanShortcut $when = PlanShortcut::Today,
        #[Assert\Date(message: 'date.invalid')]
        public ?string $date = null,
        public bool $withSubtasks = false,
    ) {
    }
}
