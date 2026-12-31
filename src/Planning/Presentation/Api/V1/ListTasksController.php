<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\ListApiTasks\ListApiTasks;
use App\Planning\Application\ListApiTasks\ListApiTasksHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/tasks', name: 'api_v1_tasks_list', methods: ['GET'], format: 'json')]
final class ListTasksController extends AbstractController
{
    public function __invoke(
        ListApiTasksHandler $listTasks,
        #[MapQueryString(validationFailedStatusCode: Response::HTTP_UNPROCESSABLE_ENTITY)] TaskFilter $filter = new TaskFilter(),
    ): JsonResponse {
        return $this->json($listTasks(new ListApiTasks($filter->project, $filter->state, $filter->externalId)));
    }
}
