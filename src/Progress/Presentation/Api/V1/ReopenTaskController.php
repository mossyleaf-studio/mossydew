<?php

declare(strict_types=1);

namespace App\Progress\Presentation\Api\V1;

use App\Planning\Application\ShowApiTask\ShowApiTaskHandler;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks/{id}/reopen', name: 'api_v1_tasks_reopen', requirements: ['id' => Requirement::ULID], methods: ['POST'], format: 'json')]
final class ReopenTaskController extends AbstractController
{
    public function __invoke(Ulid $id, ReopenTaskHandler $reopenTask, ShowApiTaskHandler $showTask): JsonResponse
    {
        $reopenTask($id);

        return $this->json($showTask($id));
    }
}
