<?php

declare(strict_types=1);

namespace App\Presentation\Api\Planning;

use App\Application\Planning\EstimateTask\EstimateTask;
use App\Application\Planning\EstimateTask\EstimateTaskHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/tasks/{id}/estimate', name: 'api_tasks_estimate', requirements: ['id' => Requirement::ULID], methods: ['POST'], format: 'json')]
final class EstimateTaskController extends AbstractController
{
    public function __invoke(Ulid $id, #[MapRequestPayload] EstimatePayload $payload, EstimateTaskHandler $estimateTask): JsonResponse
    {
        return $this->json($estimateTask(new EstimateTask($id, $payload->minutes)));
    }
}
