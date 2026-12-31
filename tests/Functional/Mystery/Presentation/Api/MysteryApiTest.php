<?php

declare(strict_types=1);

namespace App\Tests\Functional\Mystery\Presentation\Api;

use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Mystery\Domain\CaseGenerator;
use App\Mystery\Domain\CaseSource;
use App\Mystery\Domain\Investigation;
use App\Mystery\Domain\InvestigationRepository;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\ReadyMadeCase;
use App\Tests\Support\SignsInClient;
use Random\Engine\Mt19937;
use Random\Randomizer;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Uid\Ulid;

final class MysteryApiTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testThereIsNoCaseYet(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('GET', '/api/mystery');

        self::assertResponseIsSuccessful();
        self::assertSame(['investigation' => null, 'solved' => 0], self::body($client));
    }

    public function testTheFirstCaseShowsEveryClueButKeepsTheSolutionBack(): void
    {
        $client = self::readyMadeClient();

        $client->jsonRequest('POST', '/api/mystery/investigations');
        self::assertResponseStatusCodeSame(201);
        $opened = self::body($client);

        $client->jsonRequest('GET', '/api/mystery');
        self::assertResponseIsSuccessful();
        $body = self::body($client);
        self::assertSame($body, $opened);
        self::assertSame(['investigation', 'solved'], array_keys($body));
        self::assertSame(0, Json::int($body, 'solved'));
        $case = Json::array($body, 'investigation');
        self::assertSame(['id', 'size', 'rooms', 'kinds', 'furniture', 'people', 'genders', 'victim', 'clues', 'rules', 'hiddenClues', 'notes', 'solved', 'solution', 'murderer'], array_keys($case));
        $size = Json::int($case, 'size');
        self::assertCount($size * $size, Json::array($case, 'rooms'));
        self::assertCount($size * $size, Json::array($case, 'furniture'));
        self::assertCount($size, Json::array($case, 'people'));
        self::assertCount($size, array_filter(Json::array($case, 'genders'), static fn (mixed $gender): bool => \in_array($gender, ['female', 'male'], true)));
        self::assertContainsOnlyString(Json::array($case, 'kinds'));
        self::assertGreaterThanOrEqual(0, Json::int($case, 'victim'));
        self::assertLessThan($size, Json::int($case, 'victim'));
        self::assertNotSame([], Json::array($case, 'clues'));
        self::assertSame([0, false, null, null], [Json::at($case, 'hiddenClues'), Json::at($case, 'solved'), Json::at($case, 'solution'), Json::at($case, 'murderer')]);
        self::assertSame(['placements' => array_fill(0, $size, null), 'crosses' => []], Json::array($case, 'notes'));
    }

    public function testTheRouteDrawsACaseWithTheRealGenerator(): void
    {
        $client = self::signedInClient();
        self::getContainer()->set(Randomizer::class, new Randomizer(new Mt19937(7)));

        $client->jsonRequest('POST', '/api/mystery/investigations');

        self::assertResponseStatusCodeSame(201);
        $drawn = new CaseGenerator(new Randomizer(new Mt19937(7)))->generate();
        $case = Json::array(self::body($client), 'investigation');
        self::assertNotEquals((new ReadyMadeCase())->generate()->floorplan, $drawn->floorplan);
        self::assertSame($drawn->floorplan->toArray(), ['size' => $case['size'], 'rooms' => $case['rooms'], 'kinds' => $case['kinds'], 'furniture' => $case['furniture']]);
        self::assertSame($drawn->people, $case['people']);
    }

    public function testOnlyOneCaseIsOpenAtATime(): void
    {
        $client = self::readyMadeClient();
        $client->jsonRequest('POST', '/api/mystery/investigations');

        $client->jsonRequest('POST', '/api/mystery/investigations');

        self::assertResponseStatusCodeSame(422);
        self::assertSame('Finish your current case before opening a new one.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', '/api/mystery/investigations', server: ['HTTP_ACCEPT_LANGUAGE' => 'fr']);
        self::assertSame('Terminez l’enquête en cours avant d’en ouvrir une nouvelle.', Json::string(self::body($client), 'detail'));
    }

    public function testNotesAreSavedWithTheCase(): void
    {
        $client = self::readyMadeClient();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $size = Json::int(self::body($client), 'investigation', 'size');
        $case = Json::string(self::body($client), 'investigation', 'id');
        $placements = array_fill(0, $size, null);
        $placements[2] = 11;

        $client->jsonRequest('PUT', self::notesUrl($case), ['placements' => $placements, 'crosses' => [0, 5]]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('GET', '/api/mystery');
        self::assertSame(['placements' => $placements, 'crosses' => [0, 5]], Json::array(self::body($client), 'investigation', 'notes'));
    }

    public function testNotesThatDoNotFitAreRefused(): void
    {
        $client = self::readyMadeClient();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $size = Json::int(self::body($client), 'investigation', 'size');
        $notes = self::notesUrl(Json::string(self::body($client), 'investigation', 'id'));

        $client->jsonRequest('PUT', $notes, ['placements' => [null], 'crosses' => []]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('These marks do not fit the floor plan. Reload the page and try again.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('PUT', $notes, ['placements' => [$size * $size, ...array_fill(0, $size - 1, null)], 'crosses' => []]);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('PUT', $notes, ['placements' => array_fill(0, $size, null), 'crosses' => [4, 4]]);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('PUT', $notes, ['placements' => array_fill(0, $size, 'x'), 'crosses' => []]);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('GET', '/api/mystery');
        self::assertSame(['placements' => array_fill(0, $size, null), 'crosses' => []], Json::array(self::body($client), 'investigation', 'notes'));
    }

    public function testNotesAndAccusationsNeedAnOpenCase(): void
    {
        $client = self::readyMadeClient();

        $client->jsonRequest('PUT', self::notesUrl((string) new Ulid()), ['placements' => [], 'crosses' => []]);
        self::assertResponseStatusCodeSame(404);
        self::assertSame('This case no longer exists.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', self::accusationUrl((string) new Ulid()), ['placements' => [], 'murderer' => 0], ['HTTP_ACCEPT_LANGUAGE' => 'fr']);
        self::assertResponseStatusCodeSame(404);
        self::assertSame('Cette enquête n’existe plus.', Json::string(self::body($client), 'detail'));
    }

    public function testNotesAndAccusationsAimedAtAnEarlierCaseChangeNothing(): void
    {
        [$client, $user] = self::client();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $earlier = self::caseOf($user);
        $client->jsonRequest('POST', self::accusationUrl((string) $earlier->id()), ['placements' => $earlier->solution(), 'murderer' => $earlier->murderer()]);
        self::assertResponseStatusCodeSame(204);
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $current = self::caseOf($user);

        $client->jsonRequest('PUT', self::notesUrl((string) $earlier->id()), ['placements' => array_fill(0, $earlier->floorplan()->size, null), 'crosses' => [1]]);
        self::assertResponseStatusCodeSame(404);
        self::assertSame('This case no longer exists.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', self::accusationUrl((string) $earlier->id()), ['placements' => $earlier->solution(), 'murderer' => $earlier->murderer()]);
        self::assertResponseStatusCodeSame(404);

        $client->jsonRequest('GET', '/api/mystery');
        $body = self::body($client);
        self::assertSame([(string) $current->id(), false, 1], [Json::at($body, 'investigation', 'id'), Json::at($body, 'investigation', 'solved'), Json::at($body, 'solved')]);
        self::assertSame(['placements' => array_fill(0, $current->floorplan()->size, null), 'crosses' => []], Json::array($body, 'investigation', 'notes'));
    }

    public function testAWrongAccusationSaysNothingAboutWhatIsWrong(): void
    {
        [$client, $user] = self::client();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $case = self::caseOf($user);
        $solution = $case->solution();
        $accusation = self::accusationUrl((string) $case->id());

        $client->jsonRequest('POST', $accusation, ['placements' => [$solution[1], $solution[0], ...\array_slice($solution, 2)], 'murderer' => $case->murderer()]);
        self::assertResponseStatusCodeSame(422);
        $swapped = Json::string(self::body($client), 'detail');
        self::assertSame('Not quite: someone is on the wrong square, or you accused the wrong person. Check the clues and try again.', $swapped);

        $client->jsonRequest('POST', $accusation, ['placements' => $solution, 'murderer' => $case->victim()]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame($swapped, Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', $accusation, ['placements' => ['one', 'two'], 'murderer' => 'me']);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('POST', $accusation, ['placements' => $solution, 'murderer' => $case->victim()], ['HTTP_ACCEPT_LANGUAGE' => 'fr']);
        self::assertSame('Pas tout à fait : quelqu’un n’est pas sur la bonne case, ou vous accusez la mauvaise personne. Relisez les indices et réessayez.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('GET', '/api/mystery');
        self::assertSame([false, null, null, 0], [
            Json::at(self::body($client), 'investigation', 'solved'),
            Json::at(self::body($client), 'investigation', 'solution'),
            Json::at(self::body($client), 'investigation', 'murderer'),
            Json::at(self::body($client), 'solved'),
        ]);
    }

    public function testARightAccusationSolvesTheCaseAndRevealsTheSolution(): void
    {
        [$client, $user] = self::client();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $case = self::caseOf($user);
        $accusation = self::accusationUrl((string) $case->id());

        $client->jsonRequest('POST', $accusation, ['placements' => $case->solution(), 'murderer' => $case->murderer()]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('GET', '/api/mystery');
        $body = self::body($client);
        self::assertSame(1, Json::int($body, 'solved'));
        self::assertSame([true, $case->solution(), $case->murderer()], [
            Json::at($body, 'investigation', 'solved'),
            Json::at($body, 'investigation', 'solution'),
            Json::at($body, 'investigation', 'murderer'),
        ]);
        self::assertSame($case->solution(), Json::at($body, 'investigation', 'notes', 'placements'));

        $client->jsonRequest('GET', '/api/achievements');
        self::assertNotNull(array_column(self::body($client), 'unlockedAt', 'id')['first_case']);

        $client->jsonRequest('POST', $accusation, ['placements' => $case->solution(), 'murderer' => $case->murderer()]);
        self::assertResponseStatusCodeSame(404);

        $client->jsonRequest('POST', '/api/mystery/investigations');
        self::assertResponseStatusCodeSame(201);
        self::assertSame([false, 1], [Json::at(self::body($client), 'investigation', 'solved'), Json::at(self::body($client), 'solved')]);
    }

    public function testACompletedTaskRevealsAClueOnlyWhileMysteriesAreOn(): void
    {
        [$client, $user] = self::client();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $gift = self::caseOf($user);
        $client->jsonRequest('POST', self::accusationUrl((string) $gift->id()), ['placements' => $gift->solution(), 'murderer' => $gift->murderer()]);
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $hidden = Json::int(self::body($client), 'investigation', 'hiddenClues');
        self::assertGreaterThan(0, $hidden);
        self::assertSame([['kind' => 'alone_with_murderer', 'person' => Json::int(self::body($client), 'investigation', 'victim')]], Json::array(self::body($client), 'investigation', 'clues'));

        self::assertSame(0, self::completeATask($client));

        $client->jsonRequest('PATCH', '/api/me/settings', ['mysteries' => true]);
        self::assertResponseStatusCodeSame(204);
        self::assertSame(1, self::completeATask($client));

        $client->jsonRequest('GET', '/api/mystery');
        $case = Json::array(self::body($client), 'investigation');
        self::assertCount(2, Json::array($case, 'clues'));
        self::assertSame($hidden - 1, Json::int($case, 'hiddenClues'));
        self::assertNotSame('alone_with_murderer', Json::string($case, 'clues', 1, 'kind'));

        $client->jsonRequest('PATCH', '/api/me/settings', ['mysteries' => false]);
        self::assertSame(0, self::completeATask($client));
    }

    public function testEachPlayerHasTheirOwnCase(): void
    {
        [$client, $user] = self::client();
        $client->jsonRequest('POST', '/api/mystery/investigations');
        $mine = Json::string(self::body($client), 'investigation', 'id');

        $client->loginUser(SecurityUser::fromUser(self::createUser()));

        $client->jsonRequest('GET', '/api/mystery');
        self::assertSame(['investigation' => null, 'solved' => 0], self::body($client));
        $client->jsonRequest('PUT', self::notesUrl($mine), ['placements' => [], 'crosses' => []]);
        self::assertResponseStatusCodeSame(404);
        $client->jsonRequest('POST', '/api/mystery/investigations');
        self::assertResponseStatusCodeSame(201);
        $theirs = Json::string(self::body($client), 'investigation', 'id');
        self::assertNotSame($mine, $theirs);
        $client->jsonRequest('PUT', self::notesUrl($mine), ['placements' => array_fill(0, Json::int(self::body($client), 'investigation', 'size'), null), 'crosses' => [2]]);
        self::assertResponseStatusCodeSame(404);
        self::assertSame($mine, (string) self::caseOf($user)->id());
        self::assertSame([], self::caseOf($user)->notes()['crosses']);
    }

    public function testWritesCanAskForTheRefreshedCase(): void
    {
        $client = self::readyMadeClient();

        $client->jsonRequest('POST', '/api/mystery/investigations', server: ['HTTP_X_REFRESH' => json_encode(['/api/mystery'])]);

        self::assertResponseStatusCodeSame(200);
        self::assertResponseHeaderSame('X-Refreshed', '1');
        $body = self::body($client);
        self::assertSame(Json::at($body, 'data'), Json::at($body, 'refreshed', '/api/mystery'));
        self::assertNotNull(Json::at($body, 'refreshed', '/api/mystery', 'investigation'));

        $client->jsonRequest('PUT', self::notesUrl(Json::string($body, 'data', 'investigation', 'id')), ['placements' => array_fill(0, Json::int($body, 'data', 'investigation', 'size'), null), 'crosses' => [3]], ['HTTP_X_REFRESH' => json_encode(['/api/mystery'])]);

        self::assertResponseStatusCodeSame(200);
        self::assertSame([3], Json::array(self::body($client), 'refreshed', '/api/mystery', 'investigation', 'notes', 'crosses'));
    }

    /**
     * @return array{KernelBrowser, User}
     */
    private static function client(): array
    {
        $client = self::readyMadeClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));

        return [$client, $user];
    }

    private static function readyMadeClient(): KernelBrowser
    {
        $client = self::signedInClient();
        $client->disableReboot();
        self::getContainer()->set(CaseSource::class, new ReadyMadeCase());

        return $client;
    }

    private static function caseOf(User $user): Investigation
    {
        $case = self::getContainer()->get(InvestigationRepository::class)->latestOf($user);
        self::assertNotNull($case);

        return $case;
    }

    private static function notesUrl(string $case): string
    {
        return '/api/mystery/investigations/'.$case.'/notes';
    }

    private static function accusationUrl(string $case): string
    {
        return '/api/mystery/investigations/'.$case.'/accusation';
    }

    private static function completeATask(KernelBrowser $client): int
    {
        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Water the fern']);
        $client->jsonRequest('POST', '/api/tasks/'.Json::string(self::body($client), 'id').'/complete');
        self::assertResponseIsSuccessful();

        return Json::int(self::body($client), 'cluesRevealed');
    }

    /**
     * @return array<mixed>
     */
    private static function body(KernelBrowser $client): array
    {
        return Json::decode((string) $client->getResponse()->getContent());
    }
}
