<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Application\EditTask\EditTask;
use App\Planning\Application\EditTask\EditTaskHandler;
use App\Shared\Presentation\Api\DayParameter;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Uid\Ulid;

#[Route('/api/tasks/{id}', name: 'api_tasks_edit', requirements: ['id' => Requirement::ULID], methods: ['PATCH'], format: 'json')]
final class EditTaskController extends AbstractController
{
    public function __invoke(Ulid $id, #[MapRequestPayload] EditTaskPayload $payload, EditTaskHandler $editTask): JsonResponse
    {
        return $this->json($editTask(new EditTask($id, $payload->title, $payload->notes, $payload->projectId, DayParameter::of($payload->dueOn), $payload->recurrence?->toRecurrence())));
    }
}
