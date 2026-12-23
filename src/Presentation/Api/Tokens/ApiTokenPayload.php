<?php

declare(strict_types=1);

namespace App\Presentation\Api\Tokens;

use App\Domain\Identity\ApiToken;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class ApiTokenPayload
{
    public function __construct(
        #[Assert\NotBlank(message: 'name.required', normalizer: 'trim')]
        #[Assert\Length(max: ApiToken::MAX_NAME_LENGTH, maxMessage: 'name.too_long')]
        public string $name = '',
    ) {
    }
}
