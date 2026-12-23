<?php

declare(strict_types=1);

namespace App\Presentation\Api\Tokens;

use App\Application\Identity\ListApiTokens\ListApiTokensHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/tokens', name: 'api_tokens_list', methods: ['GET'], format: 'json')]
final class ListApiTokensController extends AbstractController
{
    public function __invoke(ListApiTokensHandler $listTokens): JsonResponse
    {
        return $this->json($listTokens());
    }
}
