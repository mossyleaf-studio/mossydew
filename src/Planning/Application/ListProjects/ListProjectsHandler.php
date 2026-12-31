<?php

declare(strict_types=1);

namespace App\Planning\Application\ListProjects;

use App\Planning\Application\ProjectView;
use App\Planning\Application\TaskQueries;
use App\Planning\Domain\Project;
use App\Planning\Domain\ProjectRepository;

final readonly class ListProjectsHandler
{
    public function __construct(
        private ProjectRepository $projects,
        private TaskQueries $tasks,
    ) {
    }

    /**
     * @return list<ProjectView>
     */
    public function __invoke(): array
    {
        $counts = $this->tasks->openCountByProject();

        return array_map(
            static fn (Project $project): ProjectView => ProjectView::of($project, $counts[(string) $project->id()] ?? 0),
            $this->projects->all(),
        );
    }
}
