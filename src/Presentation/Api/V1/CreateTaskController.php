<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Identity\CallingApp;
use App\Application\Planning\CreateTask\CreateTask;
use App\Application\Planning\CreateTask\CreateTaskHandler;
use App\Application\Planning\ShowApiTask\ShowApiTaskHandler;
use App\Domain\Planning\PlanShortcut;
use App\Presentation\Api\DayParameter;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks', name: 'api_v1_tasks_create', methods: ['POST'], format: 'json')]
final class CreateTaskController extends AbstractController
{
    public function __invoke(
        #[MapRequestPayload] CreateTaskPayload $payload,
        CreateTaskHandler $createTask,
        ShowApiTaskHandler $showTask,
        CallingApp $app,
    ): JsonResponse {
        $plannedOn = DayParameter::of($payload->plannedOn);
        $task = $createTask(new CreateTask(
            $payload->title,
            $payload->notes,
            $payload->projectId,
            null === $plannedOn ? PlanShortcut::None : PlanShortcut::Date,
            $plannedOn,
            DayParameter::of($payload->dueOn),
            externalId: null === $payload->externalId ? null : $app->externalIdPrefix().$payload->externalId,
            externalRevision: $payload->externalRevision,
        ));

        return $this->json($showTask(Ulid::fromString($task->id)), Response::HTTP_CREATED);
    }
}
