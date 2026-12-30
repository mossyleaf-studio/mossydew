<?php

declare(strict_types=1);

namespace App\Identity\Presentation\Api\Tokens;

use App\Identity\Application\RevokeApiToken\RevokeApiTokenHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/tokens/{id}', name: 'api_tokens_revoke', requirements: ['id' => Requirement::ULID], methods: ['DELETE'], format: 'json')]
final class RevokeApiTokenController extends AbstractController
{
    public function __invoke(Ulid $id, RevokeApiTokenHandler $revokeToken): Response
    {
        $revokeToken($id);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
