<?php

declare(strict_types=1);

namespace App\Presentation\Api\Planning;

use App\Application\Planning\ShowTask\ShowTaskHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/tasks/{id}', name: 'api_tasks_show', requirements: ['id' => Requirement::ULID], methods: ['GET'], format: 'json')]
final class ShowTaskController extends AbstractController
{
    public function __invoke(Ulid $id, ShowTaskHandler $showTask): JsonResponse
    {
        return $this->json($showTask($id));
    }
}
