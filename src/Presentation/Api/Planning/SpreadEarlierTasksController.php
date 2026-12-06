<?php

declare(strict_types=1);

namespace App\Presentation\Api\Planning;

use App\Application\Planning\SpreadEarlierTasks\SpreadEarlierTasksHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/tasks/earlier/spread', name: 'api_tasks_earlier_spread', methods: ['POST'], format: 'json')]
final class SpreadEarlierTasksController extends AbstractController
{
    public function __invoke(SpreadEarlierTasksHandler $spread): JsonResponse
    {
        return $this->json(['moved' => $spread()]);
    }
}
