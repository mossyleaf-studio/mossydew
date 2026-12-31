<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class BrainDumpPayload
{
    public function __construct(
        #[Assert\Length(max: 50000, maxMessage: 'text.too_long')]
        public string $text = '',
    ) {
    }
}
