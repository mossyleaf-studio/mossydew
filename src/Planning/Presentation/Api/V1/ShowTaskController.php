<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\ShowApiTask\ShowApiTaskHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks/{id}', name: 'api_v1_tasks_show', requirements: ['id' => Requirement::ULID], methods: ['GET'], format: 'json')]
final class ShowTaskController extends AbstractController
{
    public function __invoke(Ulid $id, ShowApiTaskHandler $showTask): JsonResponse
    {
        return $this->json($showTask($id));
    }
}
