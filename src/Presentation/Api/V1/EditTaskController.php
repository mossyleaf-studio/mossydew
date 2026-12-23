<?php

declare(strict_types=1);

namespace App\Presentation\Api\V1;

use App\Application\Planning\EditTask\EditTask;
use App\Application\Planning\EditTask\EditTaskHandler;
use App\Application\Planning\PlanTask\PlanTask;
use App\Application\Planning\PlanTask\PlanTaskHandler;
use App\Application\Planning\ShowApiTask\ShowApiTaskHandler;
use App\Domain\Planning\PlanShortcut;
use App\Presentation\Api\DayParameter;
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
        EditTaskHandler $editTask,
        PlanTaskHandler $planTask,
        ShowApiTaskHandler $showTask,
    ): JsonResponse {
        $plannedOn = DayParameter::of($payload->plannedOn);
        $editTask(new EditTask($id, $payload->title, $payload->notes, $payload->projectId, DayParameter::of($payload->dueOn), null, keepRecurrence: true));
        $planTask(new PlanTask($id, null === $plannedOn ? PlanShortcut::None : PlanShortcut::Date, $plannedOn));

        return $this->json($showTask($id));
    }
}
