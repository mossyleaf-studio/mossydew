<?php

declare(strict_types=1);

namespace App\Identity\Domain\Exception;

final class EmptyApiTokenName extends InvalidApiToken
{
    public function __construct()
    {
        parent::__construct('api_token.empty_name');
    }
}
