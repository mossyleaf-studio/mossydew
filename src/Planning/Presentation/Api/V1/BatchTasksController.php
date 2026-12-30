<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Identity\Application\CurrentUser;
use App\Planning\Application\RunBatch\BatchSlot;
use App\Planning\Domain\Exception\BatchAlreadyRunning;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/tasks/batch', name: 'api_v1_tasks_batch', methods: ['POST'], format: 'json')]
final class BatchTasksController extends AbstractController
{
    public function __invoke(
        #[MapRequestPayload] BatchTasksPayload $payload,
        Request $request,
        RunBatchOperation $run,
        CurrentUser $currentUser,
        BatchSlot $slot,
    ): JsonResponse {
        $owner = $currentUser->get();
        if (!$slot->claim($owner)) {
            throw new BatchAlreadyRunning();
        }

        try {
            return $this->json(['results' => array_map(
                static fn (mixed $operation): array => $run($operation, $request->getLocale()),
                array_values($payload->operations),
            )]);
        } finally {
            $slot->release($owner);
        }
    }
}
