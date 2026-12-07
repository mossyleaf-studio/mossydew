<?php

declare(strict_types=1);

namespace App\Presentation\Api\Planning;

use App\Application\Planning\ListTodayTasks\ListTodayTasksHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Serializer\Normalizer\AbstractNormalizer;

#[Route('/api/tasks/today', name: 'api_tasks_today', methods: ['GET'], format: 'json')]
final class ListTodayTasksController extends AbstractController
{
    public function __invoke(ListTodayTasksHandler $listToday): JsonResponse
    {
        $today = $listToday();

        return $this->json($today, context: null === $today->next ? [AbstractNormalizer::IGNORED_ATTRIBUTES => ['next', 'lowEnergy']] : []);
    }
}
