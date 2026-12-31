<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1\Exception;

use Symfony\Component\HttpFoundation\Response;

final class RefusedOperation extends \RuntimeException
{
    public function __construct(public readonly Response $response)
    {
        parent::__construct('The batch operation was refused.');
    }
}
