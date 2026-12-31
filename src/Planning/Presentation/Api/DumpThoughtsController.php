<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Application\DumpThoughts\DumpThoughts;
use App\Planning\Application\DumpThoughts\DumpThoughtsHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/tasks/brain-dump', name: 'api_tasks_brain_dump', methods: ['POST'], format: 'json')]
final class DumpThoughtsController extends AbstractController
{
    public function __invoke(#[MapRequestPayload] BrainDumpPayload $payload, DumpThoughtsHandler $dumpThoughts): JsonResponse
    {
        return $this->json($dumpThoughts(new DumpThoughts($payload->text)), Response::HTTP_CREATED);
    }
}
