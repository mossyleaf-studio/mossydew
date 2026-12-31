<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\PatchTask\PatchTask;
use App\Planning\Application\PatchTask\PatchTaskHandler;
use App\Planning\Application\ShowApiTask\ShowApiTaskHandler;
use App\Shared\Presentation\Api\DayParameter;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks/{id}', name: 'api_v1_tasks_edit', requirements: ['id' => Requirement::ULID], methods: ['PUT'], format: 'json')]
final class EditTaskController extends AbstractController
{
    public function __invoke(
        Ulid $id,
        #[MapRequestPayload] EditTaskPayload $payload,
        PatchTaskHandler $patchTask,
        ShowApiTaskHandler $showTask,
    ): JsonResponse {
        $patchTask(new PatchTask(
            $id,
            ['title', 'notes', 'projectId', 'plannedOn', 'dueOn'],
            $payload->title,
            $payload->notes,
            $payload->projectId,
            DayParameter::of($payload->plannedOn),
            DayParameter::of($payload->dueOn),
        ));

        return $this->json($showTask($id));
    }
}
