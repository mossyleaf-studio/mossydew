<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Application\WrapUpDay\WrapUpDayHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/tasks/today/wrap-up', name: 'api_tasks_today_wrap_up', methods: ['POST'], format: 'json')]
final class WrapUpDayController extends AbstractController
{
    public function __invoke(WrapUpDayHandler $wrapUp): JsonResponse
    {
        return $this->json($wrapUp());
    }
}
