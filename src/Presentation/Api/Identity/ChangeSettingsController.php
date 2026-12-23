<?php

declare(strict_types=1);

namespace App\Presentation\Api\Identity;

use App\Application\Identity\ChangeSettings\ChangeSettingsHandler;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/me/settings', name: 'api_me_settings', methods: ['PATCH'], format: 'json')]
final class ChangeSettingsController extends AbstractController
{
    public function __invoke(Request $request, ChangeSettingsHandler $changeSettings): Response
    {
        $changeSettings($request->toArray());

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
