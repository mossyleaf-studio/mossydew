<?php

declare(strict_types=1);

namespace App\Application\Planning\EnsureProject;

use App\Application\Planning\CreateProject\CreateProject;
use App\Application\Planning\CreateProject\CreateProjectHandler;
use App\Application\Planning\ProjectView;
use App\Domain\Planning\ProjectRepository;

final readonly class EnsureProjectHandler
{
    public function __construct(
        private ProjectRepository $projects,
        private CreateProjectHandler $createProject,
    ) {
    }

    public function __invoke(CreateProject $command): ProjectView
    {
        $existing = $this->projects->named($command->name);

        return null === $existing ? ($this->createProject)($command) : ProjectView::of($existing);
    }
}
