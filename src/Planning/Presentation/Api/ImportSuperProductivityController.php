<?php

declare(strict_types=1);

namespace App\Planning\Presentation\Api;

use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivity;
use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivityHandler;
use App\Planning\Application\ImportSuperProductivity\SuperProductivityBackup;
use App\Planning\Domain\Exception\UnreadableBackup;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Exception\JsonException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/imports/super-productivity', name: 'api_imports_super_productivity', methods: ['POST'], format: 'json')]
final class ImportSuperProductivityController extends AbstractController
{
    public function __invoke(Request $request, ImportSuperProductivityHandler $import): JsonResponse
    {
        return $this->json($import(new ImportSuperProductivity(static fn (): SuperProductivityBackup => self::backup($request))));
    }

    private static function backup(Request $request): SuperProductivityBackup
    {
        try {
            return SuperProductivityBackup::read($request->toArray());
        } catch (JsonException) {
            throw new UnreadableBackup();
        }
    }
}
