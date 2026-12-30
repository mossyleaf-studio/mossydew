<?php

declare(strict_types=1);

namespace App\Gamification\Presentation\Api;

use App\Gamification\Application\UpgradeFacility\UpgradeFacilityHandler;
use App\Gamification\Domain\Exception\GreenhouseChanged;
use App\Gamification\Domain\Greenhouse\Facility;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\EnumRequirement;

#[Route('/api/greenhouse/facilities/{facility}/upgrade', name: 'api_greenhouse_upgrade', requirements: ['facility' => new EnumRequirement(Facility::class)], methods: ['POST'], format: 'json')]
final class UpgradeFacilityController extends AbstractController
{
    public function __invoke(Facility $facility, #[MapRequestPayload] UpgradePayload $payload, UpgradeFacilityHandler $upgradeFacility): Response
    {
        if (!\is_int($payload->level)) {
            throw new GreenhouseChanged();
        }
        $upgradeFacility($facility, $payload->level);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
