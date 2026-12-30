<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Application;

use App\Identity\Application\ChangeSettings\ChangeSettingsHandler;
use App\Planning\Application\ListDoneTasks\ListDoneTasksHandler;
use App\Planning\Application\ListInboxTasks\ListInboxTasksHandler;
use App\Planning\Application\ListProjectTasks\ListProjectTasksHandler;
use App\Planning\Application\ListTodayTasks\ListTodayTasksHandler;
use App\Planning\Application\ListUpcomingTasks\ListUpcomingTasksHandler;
use App\Planning\Application\ListWidgetTasks\ListWidgetTasksHandler;
use App\Planning\Application\ListWidgetTasks\WidgetTaskView;
use App\Planning\Application\PlanTask\PlanTask;
use App\Planning\Application\PlanTask\PlanTaskHandler;
use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\TaskQueries;
use App\Planning\Application\TaskView;
use App\Planning\Domain\PlanShortcut;
use App\Planning\Domain\Task;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use App\Tests\Support\RecordsStatements;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class ListLoadingTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;
    use RecordsStatements;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testListsTakeAsManyQueriesForTenFamiliesAsForTwo(): void
    {
        self::getContainer()->get(ChangeSettingsHandler::class)(['adhdMode' => true]);
        $project = self::createProject('Drawings');
        $projectId = Ulid::fromString($project->id);
        $lists = [
            'matrix' => static fn () => self::getContainer()->get(ShowMatrixHandler::class)(),
            'today' => static fn () => self::getContainer()->get(ListTodayTasksHandler::class)(),
            'inbox' => static fn () => self::getContainer()->get(ListInboxTasksHandler::class)(),
            'project' => static fn () => self::getContainer()->get(ListProjectTasksHandler::class)($projectId),
            'upcoming' => static fn () => self::getContainer()->get(ListUpcomingTasksHandler::class)(),
            'done' => static fn () => self::getContainer()->get(ListDoneTasksHandler::class)(),
            'widget' => static fn () => self::getContainer()->get(ListWidgetTasksHandler::class)(),
            'api' => static fn () => self::parentIds(self::getContainer()->get(TaskQueries::class)->matching(null, null, null)),
            'changes' => static fn () => self::parentIds(self::getContainer()->get(TaskQueries::class)->changedSince(null)),
        ];

        self::seed(0, 2, $project->id);
        $withTwo = array_map($this->queries(...), $lists);
        self::seed(2, 10, $project->id);

        self::assertSame($withTwo, array_map($this->queries(...), $lists));
    }

    public function testAListedSubtaskKeepsItsParentTitleAndAListedParentCountsAllItsSubtasks(): void
    {
        $drawing = self::createTask('Fox drawing');
        $sketch = self::addSubtask($drawing, 'Sketch');
        self::addSubtask($drawing, 'Render');
        self::completeTask($sketch);
        $garden = self::createTask('Garden', PlanShortcut::Today);
        self::completeTask(self::addSubtask($garden, 'Weed'));
        self::plan(self::addSubtask($garden, 'Water'), PlanShortcut::Tomorrow);
        self::plan(self::addSubtask(self::createTask('Errands'), 'Milk'), PlanShortcut::Today);
        self::clear();

        $today = self::getContainer()->get(ListTodayTasksHandler::class)()->today;
        self::clear();
        $widget = self::getContainer()->get(ListWidgetTasksHandler::class)();

        self::assertSame(
            [['Garden', null, 2, 1], ['Milk', 'Errands', 0, 0]],
            array_map(static fn (TaskView $task): array => [$task->title, $task->parentTitle, $task->subtaskCount, $task->subtasksDone], $today),
        );
        self::assertSame(
            [['Garden', false, true], ['Milk', false, false]],
            array_slice(array_map(static fn (WidgetTaskView $task): array => [$task->title, $task->nested, $task->locked], $widget->tasks), 0, 2),
        );
    }

    public function testSubtasksAlreadyReadAreNotSelectedAgainAsListedTasks(): void
    {
        self::addSubtask(self::createTask('Fox drawing'), 'Sketch');
        self::clear();

        $reads = $this->taskReads(static fn () => self::getContainer()->get(ShowMatrixHandler::class)());

        self::assertCount(2, $reads);
        self::assertSame(1, substr_count($reads[1], '.notes'));
    }

    public function testThePublicApiListsReadNeitherSubtasksNorParents(): void
    {
        $away = self::createTask('Away');
        self::plan(self::addSubtask($away, 'Lone'), PlanShortcut::Today);
        self::clear();
        $queries = self::getContainer()->get(TaskQueries::class);
        $expected = [null, Ulid::fromString($away->id)->toRfc4122()];
        $matching = $changed = [];

        self::assertCount(1, $this->taskReads(static function () use ($queries, &$matching): void {
            $matching = self::parentIds($queries->matching(null, null, null));
        }));
        self::clear();
        self::assertCount(1, $this->taskReads(static function () use ($queries, &$changed): void {
            $changed = self::parentIds($queries->changedSince(null));
        }));
        self::assertEqualsCanonicalizing($expected, $matching);
        self::assertEqualsCanonicalizing($expected, $changed);
    }

    public function testAnEmptyListReadsNoParentOrSubtask(): void
    {
        self::clear();

        self::assertCount(1, $this->taskReads(static fn () => self::getContainer()->get(ShowMatrixHandler::class)()));
    }

    private static function seed(int $from, int $to, string $projectId): void
    {
        for ($number = $from; $number < $to; ++$number) {
            $today = self::createTask('Today '.$number, PlanShortcut::Today);
            self::plan(self::addSubtask($today, 'Listed '.$number), PlanShortcut::Today);
            self::addSubtask($today, 'Unlisted '.$number);
            self::addSubtask(self::createTask('Filed '.$number, projectId: $projectId), 'Step '.$number);
            self::plan(self::addSubtask(self::createTask('Away '.$number), 'Lone '.$number), PlanShortcut::Today);
            self::plan(self::addSubtask(self::createTask('Later '.$number), 'Soon '.$number), PlanShortcut::Tomorrow);
            self::completeTask(self::addSubtask(self::createTask('Over '.$number), 'Last '.$number));
            self::createTask('Alone '.$number, PlanShortcut::Today);
        }
    }

    private static function plan(TaskView $task, PlanShortcut $when): void
    {
        self::getContainer()->get(PlanTaskHandler::class)(new PlanTask(Ulid::fromString($task->id), $when));
    }

    private function queries(\Closure $list): int
    {
        self::clear();

        return \count($this->statements($list));
    }

    /**
     * @return list<string>
     */
    private function taskReads(\Closure $list): array
    {
        return array_values(array_filter($this->statements($list), static fn (string $sql): bool => str_contains($sql, 'FROM task ')));
    }

    /**
     * @param list<Task> $tasks
     *
     * @return list<?string>
     */
    private static function parentIds(array $tasks): array
    {
        return array_map(static fn (Task $task): ?string => $task->parent()?->id()->toRfc4122(), $tasks);
    }

    private static function clear(): void
    {
        self::getContainer()->get(EntityManagerInterface::class)->clear();
    }
}
