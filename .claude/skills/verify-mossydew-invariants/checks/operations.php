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
use App\Application\Planning\AddSubtask\AddSubtask;
use App\Application\Planning\AddSubtask\AddSubtaskHandler;
use App\Application\Planning\ChangeParent\ChangeParent;
use App\Application\Planning\ChangeParent\ChangeParentHandler;
use App\Application\Planning\ClassifyTask\ClassifyTask;
use App\Application\Planning\ClassifyTask\ClassifyTaskHandler;
use App\Application\Planning\CompleteTask\CompleteTaskHandler;
use App\Application\Planning\CreateProject\CreateProject;
use App\Application\Planning\CreateProject\CreateProjectHandler;
use App\Application\Planning\DeleteTask\DeleteTaskHandler;
use App\Application\Planning\EditTask\EditTask;
use App\Application\Planning\EditTask\EditTaskHandler;
use App\Application\Planning\ImportSuperProductivity\ImportSuperProductivity;
use App\Application\Planning\ImportSuperProductivity\ImportSuperProductivityHandler;
use App\Application\Planning\ImportSuperProductivity\SuperProductivityBackup;
use App\Application\Planning\PatchTask\PatchTask;
use App\Application\Planning\PatchTask\PatchTaskHandler;
use App\Application\Planning\PlanTask\PlanTask;
use App\Application\Planning\PlanTask\PlanTaskHandler;
use App\Application\Planning\ReopenTask\ReopenTaskHandler;
use App\Application\Planning\ReorderQuadrant\ReorderQuadrant;
use App\Application\Planning\ReorderQuadrant\ReorderQuadrantHandler;
use App\Application\Social\AcceptInvite\AcceptInviteHandler;
use App\Application\Social\LeaveGoal\LeaveGoalHandler;
use App\Domain\Gamification\Greenhouse\Facility;
use App\Domain\Planning\PlanShortcut;
use App\Domain\Planning\ProjectColor;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Recurrence;
use App\Domain\Planning\RecurrenceUnit;
use App\Domain\Shared\Day;
use Psr\Container\ContainerInterface;
use Symfony\Component\Uid\Ulid;

return [
    'complete' => static fn (ContainerInterface $c, string $task) => $c->get(CompleteTaskHandler::class)(Ulid::fromString($task)),
    'reopen' => static fn (ContainerInterface $c, string $task) => $c->get(ReopenTaskHandler::class)(Ulid::fromString($task)),
    'delete' => static fn (ContainerInterface $c, string $task) => $c->get(DeleteTaskHandler::class)(Ulid::fromString($task)),
    'edit' => static fn (ContainerInterface $c, string $task, ?string $project, bool $weekly = false) => $c->get(EditTaskHandler::class)(new EditTask(Ulid::fromString($task), 'Edited', 'Notes', null === $project ? null : Ulid::fromString($project), Day::of('2030-03-01'), $weekly ? new Recurrence(1, RecurrenceUnit::Week) : null)),
    'patch' => static fn (ContainerInterface $c, string $task, string $project) => $c->get(PatchTaskHandler::class)(new PatchTask(Ulid::fromString($task), ['projectId'], projectId: Ulid::fromString($project))),
    'plan' => static fn (ContainerInterface $c, string $task, string $day) => $c->get(PlanTaskHandler::class)(new PlanTask(Ulid::fromString($task), PlanShortcut::Date, Day::of($day), withSubtasks: true)),
    'classify' => static fn (ContainerInterface $c, string $task, string $quadrant) => $c->get(ClassifyTaskHandler::class)(new ClassifyTask(Ulid::fromString($task), Quadrant::from($quadrant), withSubtasks: true)),
    'reorder' => static fn (ContainerInterface $c, string $quadrant, array $tasks) => $c->get(ReorderQuadrantHandler::class)(new ReorderQuadrant(Quadrant::from($quadrant), array_map(Ulid::fromString(...), $tasks), withSubtasks: true)),
    'nest' => static fn (ContainerInterface $c, string $task, string $parent) => $c->get(ChangeParentHandler::class)(new ChangeParent(Ulid::fromString($task), Ulid::fromString($parent))),
    'subtask' => static fn (ContainerInterface $c, string $parent, string $title) => $c->get(AddSubtaskHandler::class)(new AddSubtask(Ulid::fromString($parent), $title)),
    'import' => static fn (ContainerInterface $c, array $backup) => $c->get(ImportSuperProductivityHandler::class)(new ImportSuperProductivity(SuperProductivityBackup::read($backup))),
    'project' => static fn (ContainerInterface $c, string $name) => $c->get(CreateProjectHandler::class)(new CreateProject($name, ProjectColor::Moss)),
    'token' => static fn (ContainerInterface $c, string $name) => $c->get(CreateApiTokenHandler::class)($name),
    'upgrade' => static fn (ContainerInterface $c, string $facility, int $level) => $c->get(UpgradeFacilityHandler::class)(Facility::from($facility), $level),
    'expedition' => static fn (ContainerInterface $c) => $c->get(LaunchExpeditionHandler::class)(),
    'plant' => static fn (ContainerInterface $c, int $pot, string $species) => $c->get(PlantMossHandler::class)(new PlantMoss($pot, $species)),
    'leave' => static fn (ContainerInterface $c, string $goal) => $c->get(LeaveGoalHandler::class)(Ulid::fromString($goal)),
    'accept' => static fn (ContainerInterface $c, string $token) => $c->get(AcceptInviteHandler::class)($token),
    'accuse' => static fn (ContainerInterface $c, string $case, array $placements, int $murderer) => $c->get(AccuseHandler::class)(new Accuse(Ulid::fromString($case), $placements, $murderer)),
    'notes' => static fn (ContainerInterface $c, string $case, array $placements) => $c->get(TakeNotesHandler::class)(new TakeNotes(Ulid::fromString($case), $placements, [])),
];
