<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Application;

use App\Planning\Application\ShowMatrix\ShowMatrixHandler;
use App\Planning\Application\TaskView;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Task;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\Json;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class TaskOrderTest extends KernelTestCase
{
    use ActsAsUser;

    public function testAQuadrantIsListedByDeadlineThenPlannedDayThenTitle(): void
    {
        $this->assertListed(['planned late', 'due', 'planned', 'apple', 'Banana'], [
            ['Banana', null, null],
            ['apple', null, null],
            ['planned', null, '2026-10-07'],
            ['due', '2026-10-08', null],
            ['planned late', '2026-10-08', '2026-10-09'],
        ]);
    }

    public function testTitlesAreListedAsInTheBrowser(): void
    {
        $titles = Json::decode((string) file_get_contents(__DIR__.'/../../../Support/title-order.json'));

        $this->assertListed($titles, array_map(static fn (mixed $title): array => [$title, null, null], array_reverse($titles)));
    }

    /**
     * @param array<mixed>                          $expected
     * @param array<array{mixed, ?string, ?string}> $tasks
     */
    private function assertListed(array $expected, array $tasks): void
    {
        $user = self::createUser();
        self::actAs($user);
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        foreach ($tasks as [$title, $dueOn, $plannedOn]) {
            self::assertIsString($title);
            $task = Task::create($user, $title, new \DateTimeImmutable());
            $task->classify(Quadrant::DoFirst, 0);
            if (null !== $dueOn) {
                $task->dueBy(new \DateTimeImmutable($dueOn));
            }
            if (null !== $plannedOn) {
                $task->planFor(new \DateTimeImmutable($plannedOn));
            }
            $entityManager->persist($task);
        }
        $entityManager->flush();

        $found = self::getContainer()->get(ShowMatrixHandler::class)();

        self::assertSame($expected, array_map(static fn (TaskView $task): string => $task->title, $found));
    }
}
