<?php

declare(strict_types=1);

namespace App\Identity\Application\CreateApiToken;

use App\Identity\Application\ApiTokenView;

final readonly class CreatedApiToken
{
    public function __construct(
        public ApiTokenView $apiToken,
        public string $token,
    ) {
    }
}
