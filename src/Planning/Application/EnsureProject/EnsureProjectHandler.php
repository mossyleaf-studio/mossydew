<?php

declare(strict_types=1);

namespace App\Planning\Application\EnsureProject;

use App\Planning\Application\CreateProject\CreateProject;
use App\Planning\Application\CreateProject\CreateProjectHandler;
use App\Planning\Application\ProjectView;
use App\Planning\Domain\ProjectRepository;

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
