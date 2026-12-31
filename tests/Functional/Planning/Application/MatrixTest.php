<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Application;

use App\Gamification\Application\ShowPlayer\ShowPlayerHandler;
use App\Planning\Application\ClassifyTask\ClassifyTask;
use App\Planning\Application\ClassifyTask\ClassifyTaskHandler;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrant;
use App\Planning\Application\ReorderQuadrant\ReorderQuadrantHandler;
use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Exception\TaskNotOpen;
use App\Planning\Domain\Quadrant;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Uid\Ulid;

final class MatrixTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        self::actAsNewUser();
    }

    public function testClassifyingPutsTheTaskLastInItsQuadrant(): void
    {
        self::createTask('Plant', quadrant: Quadrant::Schedule);
        $task = self::createTask('Thought');

        $classified = $this->classify($task, Quadrant::Schedule);
        self::assertSame(['schedule', 1], [$classified->quadrant, $classified->rank]);

        $again = $this->classify($task, Quadrant::Schedule);
        self::assertSame(1, $again->rank);

        $unsorted = $this->classify($task, null);
        self::assertSame([null, 0], [$unsorted->quadrant, $unsorted->rank]);
    }

    public function testAParentMovesAloneUnlessItsSubtasksAreAsked(): void
    {
        self::createTask('Plant', quadrant: Quadrant::Schedule);
        $parent = self::createTask('Fox drawing');
        self::addSubtask($parent, 'Sketch');
        $ink = self::addSubtask($parent, 'Ink');
        $this->classify($ink, Quadrant::Eliminate);

        $this->classify($parent, Quadrant::DoFirst);
        self::assertEquals(['Fox drawing' => 'do_first', 'Plant' => 'schedule', 'Ink' => 'eliminate', 'Sketch' => null], $this->quadrants());

        $this->classify($parent, Quadrant::Schedule, withSubtasks: true);
        $matrix = $this->byRank();
        self::assertSame(
            [['Plant', 'schedule', 0], ['Fox drawing', 'schedule', 1], ['Sketch', 'schedule', 2], ['Ink', 'schedule', 3]],
            array_map(static fn (TaskView $task): array => [$task->title, $task->quadrant, $task->rank], $matrix),
        );

        $this->classify($parent, null, withSubtasks: true);
        self::assertEquals(['Plant' => 'schedule', 'Fox drawing' => null, 'Sketch' => null, 'Ink' => null], $this->quadrants());
    }

    public function testDoneSubtasksStayWhereTheyWere(): void
    {
        $parent = self::createTask('Fox drawing', quadrant: Quadrant::Schedule);
        self::addSubtask($parent, 'Sketch');
        self::completeTask(self::addSubtask($parent, 'Ink'));

        $this->classify($parent, Quadrant::DoFirst, withSubtasks: true);

        self::assertEquals(['Fox drawing' => 'do_first', 'Sketch' => 'do_first'], $this->quadrants());
    }

    public function testDraggingAParentIntoAnotherQuadrantRanksTheAskedSubtasksLast(): void
    {
        $plant = self::createTask('Plant', quadrant: Quadrant::DoFirst);
        $parent = self::createTask('Fox drawing', quadrant: Quadrant::Schedule);
        self::addSubtask($parent, 'Sketch');

        $this->reorder(Quadrant::DoFirst, $parent, $plant);
        self::assertEquals(['Fox drawing' => 'do_first', 'Plant' => 'do_first', 'Sketch' => null], $this->quadrants());

        $this->classify($parent, Quadrant::Schedule);
        $this->reorderWithSubtasks(Quadrant::DoFirst, $parent, $plant);
        $matrix = $this->byRank();
        self::assertSame(
            [['Fox drawing', 'do_first', 0], ['Plant', 'do_first', 1], ['Sketch', 'do_first', 2]],
            array_map(static fn (TaskView $task): array => [$task->title, $task->quadrant, $task->rank], $matrix),
        );
    }

    public function testReorderingMovesTasksInAndRanksTheOthersAfter(): void
    {
        self::createTask('A', quadrant: Quadrant::DoFirst);
        self::createTask('B', quadrant: Quadrant::DoFirst);
        $c = self::createTask('C', quadrant: Quadrant::DoFirst);
        $moved = self::createTask('Moved', quadrant: Quadrant::Eliminate);
        $unsorted = self::createTask('Unsorted');

        $this->reorder(Quadrant::DoFirst, $c, $moved, $unsorted);

        $matrix = $this->byRank();
        self::assertSame(
            [['C', 'do_first', 0], ['Moved', 'do_first', 1], ['Unsorted', 'do_first', 2], ['A', 'do_first', 3], ['B', 'do_first', 4]],
            array_map(static fn (TaskView $task): array => [$task->title, $task->quadrant, $task->rank], $matrix),
        );
    }

    public function testDoneTasksCannotBeReordered(): void
    {
        $open = self::createTask('Open', quadrant: Quadrant::DoFirst);
        $done = self::createTask('Done', quadrant: Quadrant::DoFirst);
        self::completeTask($done);

        $this->expectExceptionObject(new TaskNotOpen('Done'));

        $this->reorder(Quadrant::DoFirst, $done, $open);
    }

    public function testSortingTheTwentiethTaskUnlocksMatrixSorter(): void
    {
        $task = $this->sortNineteenTasks();

        $this->classify($task, Quadrant::DoFirst);

        self::assertContains('matrix_sorter', $this->newAchievements());
    }

    public function testReorderingATwentiethTaskInUnlocksMatrixSorter(): void
    {
        $task = $this->sortNineteenTasks();

        $this->reorder(Quadrant::DoFirst, $task);

        self::assertContains('matrix_sorter', $this->newAchievements());
    }

    private function sortNineteenTasks(): TaskView
    {
        for ($i = 1; $i <= 19; ++$i) {
            self::createTask('Sorted '.$i, quadrant: Quadrant::Schedule);
        }

        return self::createTask('Twentieth');
    }

    /**
     * @return list<string>
     */
    private function newAchievements(): array
    {
        return self::getContainer()->get(ShowPlayerHandler::class)()->newAchievements;
    }

    private function classify(TaskView $task, ?Quadrant $quadrant, bool $withSubtasks = false): TaskView
    {
        return self::getContainer()->get(ClassifyTaskHandler::class)(new ClassifyTask(Ulid::fromString($task->id), $quadrant, $withSubtasks));
    }

    /**
     * @return list<TaskView>
     */
    private function byRank(): array
    {
        $matrix = self::getContainer()->get(ShowMatrixHandler::class)();
        usort($matrix, static fn (TaskView $a, TaskView $b): int => $a->rank <=> $b->rank);

        return $matrix;
    }

    /**
     * @return array<string, ?string>
     */
    private function quadrants(): array
    {
        $matrix = self::getContainer()->get(ShowMatrixHandler::class)();

        return array_combine(array_map(static fn (TaskView $task): string => $task->title, $matrix), array_map(static fn (TaskView $task): ?string => $task->quadrant, $matrix));
    }

    private function reorder(Quadrant $quadrant, TaskView ...$tasks): void
    {
        self::getContainer()->get(ReorderQuadrantHandler::class)(new ReorderQuadrant($quadrant, self::ids($tasks)));
    }

    private function reorderWithSubtasks(Quadrant $quadrant, TaskView ...$tasks): void
    {
        self::getContainer()->get(ReorderQuadrantHandler::class)(new ReorderQuadrant($quadrant, self::ids($tasks), withSubtasks: true));
    }

    /**
     * @param array<TaskView> $tasks
     *
     * @return list<Ulid>
     */
    private static function ids(array $tasks): array
    {
        return array_values(array_map(static fn (TaskView $task): Ulid => Ulid::fromString($task->id), $tasks));
    }
}
