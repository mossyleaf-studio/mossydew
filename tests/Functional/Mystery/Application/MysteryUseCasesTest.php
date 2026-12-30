<?php

declare(strict_types=1);

namespace App\Tests\Functional\Mystery\Application;

use App\Gamification\Domain\Achievement\UnlockedAchievement;
use App\Gamification\Domain\Achievement\UnlockedAchievementRepository;
use App\Identity\Application\ChangeSettings\ChangeSettingsHandler;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Mystery\Application\Accuse\Accuse;
use App\Mystery\Application\Accuse\AccuseHandler;
use App\Mystery\Application\OpenInvestigation\OpenInvestigationHandler;
use App\Mystery\Application\ShowInvestigation\CaseView;
use App\Mystery\Application\ShowInvestigation\InvestigationView;
use App\Mystery\Application\ShowInvestigation\ShowInvestigationHandler;
use App\Mystery\Application\TakeNotes\TakeNotes;
use App\Mystery\Application\TakeNotes\TakeNotesHandler;
use App\Mystery\Domain\Blueprint;
use App\Mystery\Domain\CaseSource;
use App\Mystery\Domain\Clue;
use App\Mystery\Domain\Exception\CaseStillOpen;
use App\Mystery\Domain\Exception\InvalidNotes;
use App\Mystery\Domain\Exception\WrongAccusation;
use App\Mystery\Domain\Investigation;
use App\Mystery\Domain\InvestigationRepository;
use App\Progress\Application\ReopenTask\ReopenTaskHandler;
use App\Shared\Domain\Exception\NotFound;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\PlansTasks;
use App\Tests\Support\ReadyMadeCase;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Clock\Clock;
use Symfony\Component\Uid\Ulid;

final class MysteryUseCasesTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;
    use PlansTasks;

    private User $user;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
        $this->user = self::actAsNewUser();
        self::getContainer()->set(CaseSource::class, new ReadyMadeCase());
    }

    public function testThereIsNoCaseUntilOneIsOpened(): void
    {
        $view = $this->show();

        self::assertNull($view->investigation);
        self::assertSame(0, $view->solved);
    }

    public function testTheFirstCaseIsAGiftWithEveryClueRevealedAndSavesTheBoard(): void
    {
        $opened = $this->open();
        self::clear();

        $case = $this->case();

        self::assertEquals($opened, $this->show());
        self::assertGreaterThanOrEqual(6, $case->size);
        self::assertLessThanOrEqual(14, $case->size);
        self::assertSame([$case->size * $case->size, $case->size * $case->size, $case->size], [\count($case->rooms), \count($case->furniture), \count($case->people)]);
        self::assertNotSame([], $case->clues);
        self::assertSame([0, false, null, null], [$case->hiddenClues, $case->solved, $case->solution, $case->murderer]);
        self::assertSame(['placements' => array_fill(0, $case->size, null), 'crosses' => []], $case->notes);
        self::assertContains($case->victim, array_keys($case->people));
        self::assertSame(0, $this->show()->solved);
    }

    public function testCompletedTasksRevealNothingMoreOnTheGift(): void
    {
        $this->playMysteries(true);
        $this->open();
        $clues = $this->case()->clues;

        self::assertSame(0, self::completeTask(self::createTask('Water the fern'))->cluesRevealed);
        self::assertSame([$clues, 0], [$this->case()->clues, $this->case()->hiddenClues]);
    }

    public function testTheNextCasesShowOnlyTheVictimsClueEvenAfterSwitchingMysteriesOffAndOn(): void
    {
        $this->playMysteries(true);
        $this->open();
        $this->solve();
        $this->playMysteries(false);
        $this->playMysteries(true);

        $this->open();

        $case = $this->case();
        self::assertSame([['kind' => 'alone_with_murderer', 'person' => $case->victim]], $case->clues);
        self::assertSame($case->size - 1, $case->hiddenClues);
    }

    public function testAPlayerWhoNeverHadTheGiftGetsItWithTheirNextCase(): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $solvedBeforeTheGift = Investigation::open($this->owner(), self::blueprint(), Clock::get()->now());
        $solvedBeforeTheGift->accuse($solvedBeforeTheGift->solution(), $solvedBeforeTheGift->murderer(), Clock::get()->now());
        $entityManager->persist($solvedBeforeTheGift);
        $entityManager->flush();

        $this->open();

        self::assertSame(0, $this->case()->hiddenClues);
        self::assertNotSame([], $this->case()->clues);
    }

    public function testACaseCannotBeOpenedWhileAnotherIsOpen(): void
    {
        $this->open();

        $this->expectExceptionObject(new CaseStillOpen());

        $this->open();
    }

    public function testACompletedTaskRevealsTheNextClueWhenMysteriesAreOn(): void
    {
        $this->playMysteries(true);
        $this->openAfterTheGift();
        $hidden = $this->case()->hiddenClues;

        $first = self::completeTask(self::createTask('Water the fern'));
        $afterOne = $this->case();
        $second = self::completeTask(self::createTask('Repot the aloe'));
        self::clear();
        $afterTwo = $this->case();

        self::assertSame([1, 1], [$first->cluesRevealed, $second->cluesRevealed]);
        self::assertCount(2, $afterOne->clues);
        self::assertCount(3, $afterTwo->clues);
        self::assertSame($afterOne->clues, \array_slice($afterTwo->clues, 0, 2));
        self::assertSame([$hidden - 1, $hidden - 2], [$afterOne->hiddenClues, $afterTwo->hiddenClues]);
        self::assertEquals(array_map(static fn (Clue $clue): array => $clue->toArray(), $this->entity()->revealedClues()), $afterTwo->clues);
    }

    public function testNothingIsRevealedWhileMysteriesAreOffAndTheCaseIsKept(): void
    {
        $this->openAfterTheGift();
        self::assertSame(0, self::completeTask(self::createTask('Water the fern'))->cluesRevealed);

        $this->playMysteries(true);
        self::assertSame(1, self::completeTask(self::createTask('Repot the aloe'))->cluesRevealed);

        $this->playMysteries(false);
        self::assertSame(0, self::completeTask(self::createTask('Dust the shelves'))->cluesRevealed);

        $case = $this->case();
        self::assertFalse($case->solved);
        self::assertCount(2, $case->clues);
    }

    public function testNothingIsRevealedWithoutAnOpenCase(): void
    {
        $this->playMysteries(true);

        self::assertSame(0, self::completeTask(self::createTask('Water the fern'))->cluesRevealed);
        self::assertNull($this->show()->investigation);

        $this->openWithClues(2);
        $this->solve();

        self::assertSame(0, self::completeTask(self::createTask('Repot the aloe'))->cluesRevealed);
        self::assertCount(1, $this->case()->clues);
    }

    public function testReopeningATaskHidesNothingAndCompletingItAgainRevealsNothingMore(): void
    {
        $this->playMysteries(true);
        $this->openAfterTheGift();
        $task = self::createTask('Water the fern');
        self::assertSame(1, self::completeTask($task)->cluesRevealed);

        self::getContainer()->get(ReopenTaskHandler::class)(Ulid::fromString($task->id));
        self::assertCount(2, $this->case()->clues);

        self::assertSame(0, self::completeTask($task)->cluesRevealed);
        self::assertCount(2, $this->case()->clues);
        self::assertSame(1, self::completeTask(self::createTask('Repot the aloe'))->cluesRevealed);
    }

    public function testASubtaskThatCompletesItsParentRevealsTwoClues(): void
    {
        $this->playMysteries(true);
        $this->openAfterTheGift();
        $cleaning = self::createTask('Spring cleaning');
        $windows = self::addSubtask($cleaning, 'Windows');
        self::clear();

        $completion = self::completeTask($windows);

        self::assertSame(2, $completion->cluesRevealed);
        self::assertCount(3, $this->case()->clues);
    }

    public function testNothingIsRevealedPastTheLastClue(): void
    {
        $this->playMysteries(true);
        $this->openWithClues(3);

        $revealed = array_map(static fn (string $title): int => self::completeTask(self::createTask($title))->cluesRevealed, ['Water the fern', 'Repot the aloe', 'Dust the shelves']);

        self::assertSame([1, 1, 0], $revealed);
        $case = $this->case();
        self::assertSame([3, 0], [\count($case->clues), $case->hiddenClues]);
        self::assertSame(array_map(static fn (Clue $clue): array => $clue->toArray(), \array_slice(self::blueprint()->clues, 0, 3)), $case->clues);
    }

    public function testNotesAreSavedWithTheCase(): void
    {
        $this->open();
        $placements = [null, 3, ...array_fill(0, $this->case()->size - 2, null)];

        self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($this->entity()->id(), $placements, [0, 7]));
        self::clear();

        self::assertSame(['placements' => $placements, 'crosses' => [0, 7]], $this->case()->notes);
    }

    public function testNotesThatDoNotFitTheBoardAreRefused(): void
    {
        $this->open();

        $this->expectExceptionObject(new InvalidNotes());

        self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($this->entity()->id(), [null], []));
    }

    public function testNotesNeedAnOpenCase(): void
    {
        $case = new Ulid();

        $this->assertUnreachable($case, static fn () => self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($case, [], [])));
    }

    public function testNotesAimedAtAnEarlierCaseChangeNothing(): void
    {
        $this->open();
        $earlier = $this->entity()->id();
        $this->solve();
        $this->open();
        $size = $this->case()->size;

        $this->assertUnreachable($earlier, static fn () => self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($earlier, array_fill(0, $size, null), [3])));
        self::clear();

        self::assertSame(['placements' => array_fill(0, $size, null), 'crosses' => []], $this->case()->notes);
    }

    public function testARightAccusationSolvesTheCaseAndUnlocksFirstCase(): void
    {
        $this->open();
        $entity = $this->entity();
        $solution = $entity->solution();
        $murderer = $entity->murderer();

        self::getContainer()->get(AccuseHandler::class)(new Accuse($entity->id(), $solution, $murderer));
        self::clear();

        $view = $this->show();
        $case = $this->case();
        self::assertSame(1, $view->solved);
        self::assertSame([true, $solution, $murderer], [$case->solved, $case->solution, $case->murderer]);
        self::assertSame($solution, $case->notes['placements']);
        self::assertSame(['first_case'], $this->unlocked());
    }

    public function testAWrongAccusationChangesNothing(): void
    {
        $this->open();
        $entity = $this->entity();
        $solution = $entity->solution();
        $swapped = [$solution[1], $solution[0], ...\array_slice($solution, 2)];

        try {
            self::getContainer()->get(AccuseHandler::class)(new Accuse($entity->id(), $swapped, $entity->murderer()));
            self::fail('The accusation should have been refused.');
        } catch (WrongAccusation $wrong) {
            self::assertSame('mystery.wrong_accusation', $wrong->getMessage());
        }
        self::clear();

        $case = $this->case();
        self::assertSame([false, null, null, 0], [$case->solved, $case->solution, $case->murderer, $this->show()->solved]);
        self::assertSame([], $this->unlocked());
    }

    public function testAccusingNeedsAnOpenCase(): void
    {
        $case = new Ulid();

        $this->assertUnreachable($case, static fn () => self::getContainer()->get(AccuseHandler::class)(new Accuse($case, [], 0)));
    }

    public function testAnAccusationAimedAtAnEarlierCaseChangesNothing(): void
    {
        $this->open();
        $earlier = $this->entity();
        $this->solve();
        $this->open();

        $this->assertUnreachable($earlier->id(), static fn () => self::getContainer()->get(AccuseHandler::class)(new Accuse($earlier->id(), $earlier->solution(), $earlier->murderer())));
        self::clear();

        $case = $this->case();
        self::assertSame([false, null, null, 1, ['first_case']], [$case->solved, $case->solution, $case->murderer, $this->show()->solved, $this->unlocked()]);
    }

    public function testASolvedCaseCannotBeAccusedAgain(): void
    {
        $this->open();
        $solved = $this->entity();
        $this->solve();

        $this->assertUnreachable($solved->id(), static fn () => self::getContainer()->get(AccuseHandler::class)(new Accuse($solved->id(), $solved->solution(), $solved->murderer())));
    }

    public function testASolvedCaseTakesNoMoreNotes(): void
    {
        $this->open();
        $solved = $this->entity()->id();
        $this->solve();

        $this->assertUnreachable($solved, static fn () => self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($solved, [], [])));
    }

    public function testANewCaseOpensOnceTheLastOneIsSolved(): void
    {
        $first = $this->open();
        $this->solve();

        $second = $this->open();

        $view = $this->show();
        self::assertNotSame($first->investigation?->id, $second->investigation?->id);
        self::assertSame([$second->investigation?->id, false, 1], [$view->investigation?->id, $view->investigation->solved ?? null, $view->solved]);
        self::assertSame(1, $second->solved);
    }

    public function testTheTenthSolvedCaseUnlocksTenCases(): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $blueprint = self::blueprint();
        for ($solved = 0; $solved < 8; ++$solved) {
            $case = Investigation::open($this->owner(), $blueprint, Clock::get()->now());
            $case->accuse($case->solution(), $case->murderer(), Clock::get()->now());
            $entityManager->persist($case);
        }
        $entityManager->flush();
        self::assertSame([], $this->unlocked());

        $this->open();
        $this->solve();
        self::assertSame(['first_case'], $this->unlocked());

        $this->open();
        $this->solve();
        self::assertEqualsCanonicalizing(['first_case', 'ten_cases'], $this->unlocked());
        self::assertSame(10, $this->show()->solved);
    }

    public function testEachPlayerHasTheirOwnCases(): void
    {
        $this->playMysteries(true);
        $this->open();
        $this->solve();
        $this->open();
        self::completeTask(self::createTask('Water the fern'));
        $mine = $this->case();

        self::actAsNewUser();
        $this->playMysteries(true);

        self::assertNull($this->show()->investigation);
        self::assertSame(0, $this->show()->solved);
        self::assertSame(0, self::completeTask(self::createTask('Repot the aloe'))->cluesRevealed);
        $another = Ulid::fromString($mine->id);
        $takeNotes = static fn () => self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($another, [], []));
        $this->assertUnreachable($another, $takeNotes);
        $this->open();
        $this->assertUnreachable($another, $takeNotes);

        self::actAs($this->user);
        self::assertEquals($mine, $this->case());
    }

    public function testEveryChangeOfTheCaseWaitsForTheOneBeforeIt(): void
    {
        $this->playMysteries(true);
        $task = self::createTask('Water the fern');

        self::assertTrue($this->locksTheCase(fn () => $this->open()));
        self::assertTrue($this->locksTheCase(fn () => self::getContainer()->get(TakeNotesHandler::class)(new TakeNotes($this->entity()->id(), array_fill(0, $this->case()->size, null), []))));
        self::assertTrue($this->locksTheCase(static fn () => self::completeTask($task)));
        self::assertTrue($this->locksTheCase(fn () => $this->solve()));
        self::assertFalse($this->locksTheCase(fn () => $this->show()));
    }

    private function locksTheCase(\Closure $change): bool
    {
        $queries = self::getContainer()->get('doctrine.debug_data_holder');
        $queries->reset();
        $change();
        $sql = array_column(array_merge([], ...array_values($queries->getData())), 'sql');

        return [] !== preg_grep('/\bFROM investigation\b.*\bFOR UPDATE\b/s', array_filter($sql, is_string(...)));
    }

    private function show(): InvestigationView
    {
        return self::getContainer()->get(ShowInvestigationHandler::class)();
    }

    private function case(): CaseView
    {
        $case = $this->show()->investigation;
        self::assertNotNull($case);

        return $case;
    }

    private function open(): InvestigationView
    {
        return self::getContainer()->get(OpenInvestigationHandler::class)();
    }

    private function openAfterTheGift(): void
    {
        $this->open();
        $this->solve();
        $this->open();
    }

    private function solve(): void
    {
        $entity = $this->entity();
        self::getContainer()->get(AccuseHandler::class)(new Accuse($entity->id(), $entity->solution(), $entity->murderer()));
    }

    private function assertUnreachable(Ulid $case, \Closure $change): void
    {
        try {
            $change();
            self::fail('A case that is not the open one was reachable.');
        } catch (NotFound $notFound) {
            self::assertSame(['investigation', (string) $case], [$notFound->parameters()['subject'], $notFound->parameters()['id']]);
        }
    }

    private function entity(): Investigation
    {
        $entity = self::getContainer()->get(InvestigationRepository::class)->latestOf($this->user);
        self::assertNotNull($entity);

        return $entity;
    }

    private function openWithClues(int $count): void
    {
        $blueprint = self::blueprint();
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->persist(Investigation::open(
            $this->owner(),
            new Blueprint($blueprint->floorplan, $blueprint->people, $blueprint->genders, $blueprint->victim, $blueprint->solution, \array_slice($blueprint->clues, 0, $count), $blueprint->rules),
            Clock::get()->now(),
        ));
        $entityManager->flush();
    }

    private function playMysteries(bool $plays): void
    {
        self::getContainer()->get(ChangeSettingsHandler::class)(['mysteries' => $plays]);
    }

    private function owner(): User
    {
        return self::getContainer()->get(UserRepository::class)->get($this->user->id());
    }

    private static function blueprint(): Blueprint
    {
        return new ReadyMadeCase()->generate();
    }

    private static function clear(): void
    {
        self::getContainer()->get(EntityManagerInterface::class)->clear();
    }

    /**
     * @return list<string>
     */
    private function unlocked(): array
    {
        return array_map(
            static fn (UnlockedAchievement $achievement): string => $achievement->achievement(),
            self::getContainer()->get(UnlockedAchievementRepository::class)->of($this->user),
        );
    }
}
