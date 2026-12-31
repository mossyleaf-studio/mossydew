<?php

declare(strict_types=1);

namespace App\Progress\Presentation\Api\V1;

use App\Planning\Application\ShowApiTask\ShowApiTaskHandler;
use App\Progress\Application\CompleteTask\CompleteTaskHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks/{id}/complete', name: 'api_v1_tasks_complete', requirements: ['id' => Requirement::ULID], methods: ['POST'], format: 'json')]
final class CompleteTaskController extends AbstractController
{
    public function __invoke(Ulid $id, CompleteTaskHandler $completeTask, ShowApiTaskHandler $showTask): JsonResponse
    {
        $completeTask($id);

        return $this->json($showTask($id));
    }
}
