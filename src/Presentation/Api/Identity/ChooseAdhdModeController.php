<?php

declare(strict_types=1);

namespace App\Presentation\Api\Identity;

use App\Application\Identity\ChooseAdhdMode\ChooseAdhdModeHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/me/adhd-mode', name: 'api_me_adhd_mode', methods: ['PUT'], format: 'json')]
final class ChooseAdhdModeController extends AbstractController
{
    public function __invoke(#[MapRequestPayload] AdhdModePayload $payload, ChooseAdhdModeHandler $chooseAdhdMode): Response
    {
        $chooseAdhdMode($payload->enabled);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
