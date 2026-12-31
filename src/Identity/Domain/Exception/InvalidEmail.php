<?php

declare(strict_types=1);

namespace App\Identity\Domain\Exception;

final class InvalidEmail extends InvalidUser
{
    public function __construct(string $email)
    {
        parent::__construct('user.invalid_email', ['email' => $email]);
    }
}
