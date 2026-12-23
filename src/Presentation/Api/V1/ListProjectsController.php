<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Planning\ListProjects\ListProjectsHandler;
use App\Application\Planning\ProjectView;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/projects', name: 'api_v1_projects_list', methods: ['GET'], format: 'json')]
final class ListProjectsController extends AbstractController
{
    public function __invoke(ListProjectsHandler $listProjects): JsonResponse
    {
        return $this->json(array_map(
            static fn (ProjectView $project): array => ['id' => $project->id, 'name' => $project->name, 'color' => $project->color],
            $listProjects(),
        ));
    }
}
