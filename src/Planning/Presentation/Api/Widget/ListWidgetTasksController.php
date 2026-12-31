<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api\Widget;

use App\Planning\Application\ListWidgetTasks\ListWidgetTasksHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Serializer\Normalizer\AbstractNormalizer;

#[Route('/widget/today', name: 'widget_today', methods: ['GET'], format: 'json')]
final class ListWidgetTasksController extends AbstractController
{
    public function __invoke(ListWidgetTasksHandler $listTasks): JsonResponse
    {
        $widget = $listTasks();

        return $this->json($widget, context: null === $widget->next ? [AbstractNormalizer::IGNORED_ATTRIBUTES => ['next']] : []);
    }
}
