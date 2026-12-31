<?php

declare(strict_types=1);

namespace App\Mystery\Domain\Exception;

use App\Shared\Domain\Exception\DomainException;

final class WrongAccusation extends DomainException
{
    public function __construct()
    {
        parent::__construct('mystery.wrong_accusation');
    }
}
