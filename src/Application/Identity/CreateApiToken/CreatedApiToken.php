<?php

declare(strict_types=1);

namespace App\Application\Identity\CreateApiToken;

use App\Application\Identity\ApiTokenView;

final readonly class CreatedApiToken
{
    public function __construct(
        public ApiTokenView $apiToken,
        public string $token,
    ) {
    }
}
