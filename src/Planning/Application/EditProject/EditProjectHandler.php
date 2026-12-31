<?php

declare(strict_types=1);

namespace App\Planning\Application\EditProject;

use App\Planning\Application\ProjectView;
use App\Planning\Domain\Exception\DuplicateProjectName;
use App\Planning\Domain\ProjectRepository;
use App\Shared\Application\Transaction;
use App\Shared\Domain\PlainText;

final readonly class EditProjectHandler
{
    public function __construct(
        private ProjectRepository $projects,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(EditProject $command): ProjectView
    {
        $project = $this->projects->get($command->id);
        $homonym = $this->projects->named($command->name);
        if (null !== $homonym && !$homonym->id()->equals($project->id())) {
            throw new DuplicateProjectName(trim(PlainText::of($command->name)));
        }

        $project->rename($command->name);
        $project->recolor($command->color);
        $this->transaction->commit();

        return ProjectView::of($project);
    }
}
