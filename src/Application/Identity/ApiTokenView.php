<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Domain\Identity\ApiToken;

final readonly class ApiTokenView
{
    private function __construct(
        public string $id,
        public string $name,
        public string $createdAt,
        public ?string $lastUsedAt,
    ) {
    }

    public static function of(ApiToken $token): self
    {
        return new self((string) $token->id(), $token->name(), $token->createdAt()->format(\DATE_ATOM), $token->lastUsedAt()?->format(\DATE_ATOM));
    }
}
