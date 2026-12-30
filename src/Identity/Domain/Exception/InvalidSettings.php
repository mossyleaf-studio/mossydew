<?php

declare(strict_types=1);

namespace App\Identity\Domain\Exception;

final class InvalidSettings extends InvalidUser
{
    public function __construct()
    {
        parent::__construct('identity.invalid_settings');
    }
}
