<?php

declare(strict_types=1);

namespace App\Presentation\Api\Identity;

use App\Application\Identity\ChooseLowEnergy\ChooseLowEnergyHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/me/low-energy', name: 'api_me_low_energy', methods: ['PUT'], format: 'json')]
final class ChooseLowEnergyController extends AbstractController
{
    public function __invoke(#[MapRequestPayload] LowEnergyPayload $payload, ChooseLowEnergyHandler $chooseLowEnergy): Response
    {
        $chooseLowEnergy($payload->on);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
