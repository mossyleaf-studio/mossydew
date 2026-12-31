<?php

declare(strict_types=1);

use App\Identity\Application\CreateApiToken\CreateApiTokenHandler;
use App\Gamification\Application\LaunchExpedition\LaunchExpeditionHandler;
use App\Gamification\Application\PlantMoss\PlantMoss;
use App\Gamification\Application\PlantMoss\PlantMossHandler;
use App\Gamification\Application\UpgradeFacility\UpgradeFacilityHandler;
use App\Mystery\Application\Accuse\Accuse;
use App\Mystery\Application\Accuse\AccuseHandler;
use App\Mystery\Application\TakeNotes\TakeNotes;
use App\Mystery\Application\TakeNotes\TakeNotesHandler;
use App\Planning\Application\AddSubtask\AddSubtask;
use App\Planning\Application\AddSubtask\AddSubtaskHandler;
use App\Planning\Application\ChangeParent\ChangeParent;
use App\Planning\Application\ChangeParent\ChangeParentHandler;
use App\Planning\Application\ClassifyTask\ClassifyTask;
use App\Planning\Application\ClassifyTask\ClassifyTaskHandler;
use App\Progress\Application\CompleteTask\CompleteTaskHandler;
use App\Planning\Application\CreateProject\CreateProject;
use App\Planning\Application\CreateProject\CreateProjectHandler;
use App\Planning\Application\DeleteTask\DeleteTaskHandler;
use App\Planning\Application\EditTask\EditTask;
use App\Planning\Application\EditTask\EditTaskHandler;
use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivity;
use App\Planning\Application\ImportSuperProductivity\ImportSuperProductivityHandler;
use App\Planning\Application\ImportSuperProductivity\SuperProductivityBackup;
use App\Planning\Application\PatchTask\PatchTask;
use App\Planning\Application\PatchTask\PatchTaskHandler;
use App\Planning\Application\PlanTask\PlanTask;
use App\Planning\Application\PlanTask\PlanTaskHandler;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrant;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrantHandler;
use App\Social\Application\AcceptInvite\AcceptInviteHandler;
use App\Social\Application\LeaveGoal\LeaveGoalHandler;
use App\Gamification\Domain\Greenhouse\Facility;
use App\Planning\Domain\PlanShortcut;
use App\Planning\Domain\ProjectColor;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Recurrence;
use App\Planning\Domain\RecurrenceUnit;
use App\Shared\Domain\Day;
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
