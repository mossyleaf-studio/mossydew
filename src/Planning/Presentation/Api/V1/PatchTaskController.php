<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\PatchTask\PatchTask;
use App\Planning\Application\PatchTask\PatchTaskHandler;
use App\Planning\Application\ShowApiTask\ShowApiTaskHandler;
use App\Shared\Presentation\Api\DayParameter;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/v1/tasks/{id}', name: 'api_v1_tasks_patch', requirements: ['id' => Requirement::ULID], methods: ['PATCH'], format: 'json')]
final class PatchTaskController extends AbstractController
{
    public function __invoke(
        Ulid $id,
        Request $request,
        PatchTaskHandler $patchTask,
        ShowApiTaskHandler $showTask,
        #[MapRequestPayload] PatchTaskPayload $payload = new PatchTaskPayload(),
    ): JsonResponse {
        $patchTask(new PatchTask(
            $id,
            array_map(strval(...), $request->getPayload()->keys()),
            $payload->title,
            $payload->notes,
            $payload->projectId,
            DayParameter::of($payload->plannedOn),
            DayParameter::of($payload->dueOn),
            $payload->externalRevision,
        ));

        return $this->json($showTask($id));
    }
}
