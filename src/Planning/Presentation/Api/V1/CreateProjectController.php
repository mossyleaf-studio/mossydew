<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\CreateProject\CreateProject;
use App\Planning\Application\EnsureProject\EnsureProjectHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/projects', name: 'api_v1_projects_create', methods: ['POST'], format: 'json')]
final class CreateProjectController extends AbstractController
{
    public function __invoke(#[MapRequestPayload] CreateProjectPayload $payload, EnsureProjectHandler $ensureProject): JsonResponse
    {
        return $this->json(ProjectJson::of($ensureProject(new CreateProject($payload->name, $payload->color))), Response::HTTP_CREATED);
    }
}
