<?php

declare(strict_types=1);

namespace App\Identity\Domain\Exception;

final class DuplicateApiTokenName extends InvalidApiToken
{
    public function __construct(string $name)
    {
        parent::__construct('api_token.duplicate_name', ['name' => $name]);
    }
}
