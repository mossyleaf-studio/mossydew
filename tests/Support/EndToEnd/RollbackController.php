<?php

declare(strict_types=1);

namespace App\Tests\Support\EndToEnd;

use DAMA\DoctrineTestBundle\Doctrine\DBAL\StaticDriver;
use Symfony\Component\HttpFoundation\Response;

final readonly class RollbackController
{
    public function __invoke(): Response
    {
        StaticDriver::rollBack();
        StaticDriver::beginTransaction();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
