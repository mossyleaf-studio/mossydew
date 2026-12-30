<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class ChangesFilter
{
    public function __construct(
        #[Assert\DateTime(format: \DATE_ATOM, message: 'date.invalid')]
        public ?string $since = null,
    ) {
    }
}
