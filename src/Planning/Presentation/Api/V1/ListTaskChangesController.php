<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\V1;

use App\Planning\Application\ListTaskChanges\ListTaskChangesHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/v1/tasks/changes', name: 'api_v1_tasks_changes', methods: ['GET'], format: 'json')]
final class ListTaskChangesController extends AbstractController
{
    public function __invoke(
        ListTaskChangesHandler $listChanges,
        #[MapQueryString(validationFailedStatusCode: Response::HTTP_UNPROCESSABLE_ENTITY)] ChangesFilter $filter = new ChangesFilter(),
    ): JsonResponse {
        return $this->json($listChanges(null === $filter->since || '' === $filter->since ? null : new \DateTimeImmutable($filter->since)));
    }
}
