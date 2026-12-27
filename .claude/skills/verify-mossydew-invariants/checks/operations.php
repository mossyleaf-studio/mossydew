<?php

declare(strict_types=1);

use App\Application\Identity\CreateApiToken\CreateApiTokenHandler;
use App\Application\Gamification\LaunchExpedition\LaunchExpeditionHandler;
use App\Application\Gamification\PlantMoss\PlantMoss;
use App\Application\Gamification\PlantMoss\PlantMossHandler;
use App\Application\Gamification\UpgradeFacility\UpgradeFacilityHandler;
use App\Application\Mystery\Accuse\Accuse;
use App\Application\Mystery\Accuse\AccuseHandler;
use App\Application\Mystery\TakeNotes\TakeNotes;
use App\Application\Mystery\TakeNotes\TakeNotesHandler;
use App\Application\Planning\CompleteTask\CompleteTaskHandler;
use App\Application\Planning\CreateProject\CreateProject;
use App\Application\Planning\CreateProject\CreateProjectHandler;
use App\Application\Planning\DeleteTask\DeleteTaskHandler;
use App\Application\Planning\ReopenTask\ReopenTaskHandler;
use App\Application\Social\AcceptInvite\AcceptInviteHandler;
use App\Domain\Gamification\Greenhouse\Facility;
use App\Domain\Planning\ProjectColor;
use Psr\Container\ContainerInterface;
use Symfony\Component\Uid\Ulid;

return [
    'complete' => static fn (ContainerInterface $c, string $task) => $c->get(CompleteTaskHandler::class)(Ulid::fromString($task)),
    'reopen' => static fn (ContainerInterface $c, string $task) => $c->get(ReopenTaskHandler::class)(Ulid::fromString($task)),
    'delete' => static fn (ContainerInterface $c, string $task) => $c->get(DeleteTaskHandler::class)(Ulid::fromString($task)),
    'project' => static fn (ContainerInterface $c, string $name) => $c->get(CreateProjectHandler::class)(new CreateProject($name, ProjectColor::Moss)),
    'token' => static fn (ContainerInterface $c, string $name) => $c->get(CreateApiTokenHandler::class)($name),
    'upgrade' => static fn (ContainerInterface $c, string $facility) => $c->get(UpgradeFacilityHandler::class)(Facility::from($facility)),
    'expedition' => static fn (ContainerInterface $c) => $c->get(LaunchExpeditionHandler::class)(),
    'plant' => static fn (ContainerInterface $c, int $pot, string $species) => $c->get(PlantMossHandler::class)(new PlantMoss($pot, $species)),
    'accept' => static fn (ContainerInterface $c, string $token) => $c->get(AcceptInviteHandler::class)($token),
    'accuse' => static fn (ContainerInterface $c, string $case, array $placements, int $murderer) => $c->get(AccuseHandler::class)(new Accuse(Ulid::fromString($case), $placements, $murderer)),
    'notes' => static fn (ContainerInterface $c, string $case, array $placements) => $c->get(TakeNotesHandler::class)(new TakeNotes(Ulid::fromString($case), $placements, [])),
];
