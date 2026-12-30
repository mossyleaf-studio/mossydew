<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Exception;

use App\Shared\Domain\Exception\DomainException;

abstract class InvalidGameAction extends DomainException
{
}
