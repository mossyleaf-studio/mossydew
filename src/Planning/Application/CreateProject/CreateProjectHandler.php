<?php

declare(strict_types=1);

namespace App\Planning\Application\CreateProject;

use App\Identity\Application\CurrentUser;
use App\Planning\Application\ProjectView;
use App\Planning\Domain\Exception\DuplicateProjectName;
use App\Planning\Domain\Project;
use App\Planning\Domain\ProjectRepository;
use App\Shared\Application\Transaction;
use App\Shared\Domain\PlainText;
use Psr\Clock\ClockInterface;

final readonly class CreateProjectHandler
{
    public function __construct(
        private ProjectRepository $projects,
        private CurrentUser $currentUser,
        private Transaction $transaction,
        private ClockInterface $clock,
    ) {
    }

    public function __invoke(CreateProject $command): ProjectView
    {
        if (null !== $this->projects->named($command->name)) {
            throw new DuplicateProjectName(trim(PlainText::of($command->name)));
        }

        $project = Project::create($this->currentUser->get(), $command->name, $command->color, $this->clock->now(), $this->projects->nextPosition());
        $this->projects->add($project);
        $this->transaction->commit();

        return ProjectView::of($project);
    }
}
