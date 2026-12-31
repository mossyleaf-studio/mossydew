<?php

declare(strict_types=1);

namespace App\Identity\Presentation\Api\Tokens;

use App\Identity\Application\CreateApiToken\CreateApiTokenHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/tokens', name: 'api_tokens_create', methods: ['POST'], format: 'json')]
final class CreateApiTokenController extends AbstractController
{
    public function __invoke(#[MapRequestPayload] ApiTokenPayload $payload, CreateApiTokenHandler $createToken): JsonResponse
    {
        return $this->json($createToken($payload->name), Response::HTTP_CREATED);
    }
}
