<?php

declare(strict_types=1);

namespace App\Application\Planning\Api;

final class ExternalId
{
    public static function ofCaller(?string $externalId, string $prefix): ?string
    {
        return null !== $externalId && str_starts_with($externalId, $prefix) ? substr($externalId, \strlen($prefix)) : null;
    }
}
