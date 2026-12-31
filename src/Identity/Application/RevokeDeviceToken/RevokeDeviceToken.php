<?php

declare(strict_types=1);

namespace App\Identity\Application\RevokeDeviceToken;

final readonly class RevokeDeviceToken
{
    public function __construct(#[\SensitiveParameter] public string $secret)
    {
    }
}
