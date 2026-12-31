<?php

declare(strict_types=1);

namespace App\Tests\Functional\Planning\Presentation\Api;

use App\Identity\Infrastructure\Security\SecurityUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class TaskApiTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testTaskLifecycle(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Book the vet', 'notes' => 'Booklet', 'plan' => 'tomorrow', 'dueOn' => '2026-10-09', 'quadrant' => 'do_first']);
        self::assertResponseStatusCodeSame(201);
        $task = self::body($client);
        $id = Json::string($task, 'id');
        self::assertSame(['Book the vet', 'Booklet', '2026-10-07', '2026-10-09', 'do_first', false], [$task['title'], $task['notes'], $task['plannedOn'], $task['dueOn'], $task['quadrant'], $task['done']]);

        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Book the vet today', 'dueOn' => null]);
        self::assertResponseIsSuccessful();
        self::assertSame(['Book the vet today', null, null], [Json::at(self::body($client), 'title'), Json::at(self::body($client), 'notes'), Json::at(self::body($client), 'dueOn')]);

        $client->jsonRequest('POST', "/api/tasks/$id/plan", ['when' => 'date', 'date' => '2026-10-20']);
        self::assertResponseIsSuccessful();
        self::assertSame('2026-10-20', Json::string(self::body($client), 'plannedOn'));

        $client->jsonRequest('POST', "/api/tasks/$id/classify", ['quadrant' => 'schedule']);
        self::assertResponseIsSuccessful();
        self::assertSame('schedule', Json::string(self::body($client), 'quadrant'));

        $client->jsonRequest('POST', "/api/tasks/$id/complete");
        self::assertResponseIsSuccessful();
        $completion = self::body($client);
        self::assertTrue(Json::at($completion, 'task', 'done'));
        self::assertSame(['xp' => 26], Json::array($completion, 'reward'));
        self::assertSame(['amount' => 12, 'base' => 12, 'watering' => 0, 'mist' => 0], Json::array($completion, 'dew'));
        self::assertSame(12, Json::int($completion, 'player', 'dew'));
        self::assertSame([], Json::array($completion, 'newSpecies'));
        self::assertSame(26, Json::int($completion, 'player', 'xp'));
        self::assertSame(['first_drop'], Json::array($completion, 'player', 'newAchievements'));

        $client->jsonRequest('POST', "/api/tasks/$id/reopen");
        self::assertResponseIsSuccessful();
        self::assertFalse(Json::at(self::body($client), 'done'));

        $client->jsonRequest('DELETE', "/api/tasks/$id");
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('GET', '/api/matrix');
        self::assertSame([], self::body($client));
    }

    #[DataProvider('outOfRange')]
    public function testADayOutOfRangeIsRefusedInTheUsersLanguage(string $locale, string $day, string $message): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('PATCH', '/api/me/settings', ['language' => $locale]);

        foreach ([['plan' => 'date', 'planDate' => $day], ['dueOn' => $day]] as $days) {
            $client->jsonRequest('POST', '/api/tasks', ['title' => 'Vet'] + $days);
            self::assertResponseStatusCodeSame(422);
            self::assertSame($message, Json::string(self::body($client), 'detail'));
        }
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], self::body($client));

        foreach (["/api/tasks/upcoming?from=$day", "/api/tasks/done?before=$day"] as $url) {
            $client->jsonRequest('GET', $url);
            self::assertResponseStatusCodeSame(422);
            self::assertSame($message, Json::string(self::body($client), 'detail'));
        }
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function outOfRange(): iterable
    {
        yield 'english' => ['en', '9999-12-31', '“9999-12-31” is out of range: pick a day from 2000-01-01 to 2099-12-31.'];
        yield 'french' => ['fr', '1999-12-31', '« 1999-12-31 » est hors limites : choisissez un jour du 2000-01-01 au 2099-12-31.'];
    }

    public function testSubtasks(): void
    {
        $client = self::signedInClient();
        $parent = self::create($client, 'Fox drawing');

        $client->jsonRequest('POST', "/api/tasks/$parent/subtasks", ['title' => 'Sketch']);
        self::assertResponseStatusCodeSame(201);
        $subtask = self::body($client);
        self::assertSame([$parent, 'Fox drawing', false], [$subtask['parentId'], $subtask['parentTitle'], $subtask['done']]);
        $id = Json::string($subtask, 'id');

        $client->jsonRequest('GET', "/api/tasks/$parent/subtasks");
        self::assertResponseIsSuccessful();
        self::assertSame([$id], array_column(self::body($client), 'id'));

        $client->jsonRequest('POST', "/api/tasks/$parent/complete");
        self::assertResponseStatusCodeSame(422);
        self::assertSame('“Fox drawing” completes by itself once all its subtasks are done.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', "/api/tasks/$id/subtasks", ['title' => 'Pencils']);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('POST', "/api/tasks/$parent/subtasks", ['title' => ' ']);
        self::assertResponseStatusCodeSame(422);

        $loose = self::create($client, 'Colouring');
        $client->jsonRequest('POST', "/api/tasks/$loose/parent", ['parentId' => $parent]);
        self::assertResponseIsSuccessful();
        self::assertSame($parent, Json::string(self::body($client), 'parentId'));
        $client->jsonRequest('POST', "/api/tasks/$parent/parent", ['parentId' => $parent]);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', "/api/tasks/$loose/parent", ['parentId' => null]);
        self::assertResponseIsSuccessful();
        self::assertNull(Json::at(self::body($client), 'parentId'));

        $client->jsonRequest('POST', "/api/tasks/$id/complete");
        self::assertResponseIsSuccessful();
        self::assertSame([true, 1, 1], [Json::at(self::body($client), 'parent', 'done'), Json::at(self::body($client), 'parent', 'subtaskCount'), Json::at(self::body($client), 'parent', 'subtasksDone')]);
    }

    public function testPlanCanCarryTheOpenSubtasks(): void
    {
        $client = self::signedInClient();
        $parent = self::create($client, 'Fox drawing', ['plan' => 'today']);
        $ink = '';
        foreach (['Sketch', 'Ink', 'Wash'] as $title) {
            $client->jsonRequest('POST', "/api/tasks/$parent/subtasks", ['title' => $title]);
            $ink = 'Ink' === $title ? Json::string(self::body($client), 'id') : $ink;
        }
        $client->jsonRequest('POST', "/api/tasks/$ink/complete");
        self::assertResponseIsSuccessful();

        $client->jsonRequest('POST', "/api/tasks/$parent/plan", ['when' => 'tomorrow', 'withSubtasks' => true]);
        self::assertResponseIsSuccessful();
        self::assertSame('2026-10-07', Json::string(self::body($client), 'plannedOn'));

        $client->jsonRequest('GET', "/api/tasks/$parent/subtasks");
        self::assertSame(['Sketch' => '2026-10-07', 'Ink' => '2026-10-06', 'Wash' => '2026-10-07'], array_column(self::body($client), 'plannedOn', 'title'));

        $client->jsonRequest('POST', "/api/tasks/$parent/plan", ['when' => 'tomorrow', 'withSubtasks' => 'yes']);
        self::assertResponseStatusCodeSame(422);
    }

    public function testInvalidPayloadsAre422(): void
    {
        $client = self::signedInClient();

        foreach ([['title' => '  '], ['title' => str_repeat('a', 201)], ['title' => 'Vet', 'dueOn' => '2026-02-30'], ['title' => 'Vet', 'plan' => 'date'], ['title' => 'Vet', 'plan' => 'someday'], ['title' => 'Vet', 'quadrant' => 'urgent']] as $payload) {
            $client->jsonRequest('POST', '/api/tasks', $payload);
            self::assertResponseStatusCodeSame(422, (string) json_encode($payload));
        }
    }

    public function testRecurrence(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Water the ferns', ['plan' => 'today']);
        self::assertNull(Json::at(self::body($client), 'recurrence'));

        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water the ferns', 'recurrence' => ['interval' => 2, 'unit' => 'week']]);
        self::assertResponseIsSuccessful();
        self::assertSame(['interval' => 2, 'unit' => 'week'], Json::array(self::body($client), 'recurrence'));

        $client->jsonRequest('POST', "/api/tasks/$id/complete");
        self::assertResponseIsSuccessful();
        self::assertNull(Json::at(self::body($client), 'task', 'recurrence'));

        $client->jsonRequest('GET', '/api/tasks/upcoming?from=2026-10-20');
        self::assertSame(['Water the ferns', '2026-10-20', ['interval' => 2, 'unit' => 'week']], [Json::string(self::body($client), 'tasks', 0, 'title'), Json::string(self::body($client), 'tasks', 0, 'plannedOn'), Json::array(self::body($client), 'tasks', 0, 'recurrence')]);

        $next = Json::string(self::body($client), 'tasks', 0, 'id');
        $client->jsonRequest('PATCH', "/api/tasks/$next", ['title' => 'Water the ferns', 'recurrence' => null]);
        self::assertResponseIsSuccessful();
        self::assertNull(Json::at(self::body($client), 'recurrence'));
    }

    public function testInvalidRecurrencesAre422(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Water the ferns');

        foreach ([['interval' => 0, 'unit' => 'week'], ['interval' => 366, 'unit' => 'day'], ['interval' => 1, 'unit' => 'fortnight'], ['interval' => 'often', 'unit' => 'week'], ['unit' => 'week']] as $recurrence) {
            $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water the ferns', 'recurrence' => $recurrence]);
            self::assertResponseStatusCodeSame(422, (string) json_encode($recurrence));
        }

        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water the ferns', 'recurrence' => ['interval' => 400, 'unit' => 'day']]);
        self::assertSame('recurrence.interval', Json::string(self::body($client), 'violations', 0, 'propertyPath'));

        $client->jsonRequest('POST', "/api/tasks/$id/complete");
        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water the ferns', 'recurrence' => ['interval' => 1, 'unit' => 'week']]);
        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
    }

    public function testCompletingTwiceIs422(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Vet');
        $client->jsonRequest('POST', "/api/tasks/$id/complete");

        $client->jsonRequest('POST', "/api/tasks/$id/complete");

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame(422, Json::int(self::body($client), 'status'));
    }

    public function testShowTask(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Fox drawing', ['dueOn' => '2026-10-09']);

        $client->jsonRequest('GET', "/api/tasks/$id");

        self::assertResponseIsSuccessful();
        $body = self::body($client);
        self::assertSame([$id, 'Fox drawing', '2026-10-09', false], [Json::string($body, 'id'), Json::string($body, 'title'), Json::string($body, 'dueOn'), Json::at($body, 'done')]);
        $client->jsonRequest('GET', '/api/tasks/01K00000000000000000000000');
        self::assertResponseStatusCodeSame(404);
    }

    public function testUnknownTaskIs404(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/tasks/01K00000000000000000000000/complete');

        self::assertResponseStatusCodeSame(404);
    }

    public function testEstimate(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Vet', ['plan' => 'today']);
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertNull(Json::at(self::body($client), 'today', 0, 'estimateMinutes'));

        $client->jsonRequest('POST', "/api/tasks/$id/estimate", ['minutes' => 60]);
        self::assertResponseIsSuccessful();
        self::assertSame(60, Json::int(self::body($client), 'estimateMinutes'));
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertSame(60, Json::at(self::body($client), 'today', 0, 'estimateMinutes'));

        $client->jsonRequest('POST', "/api/tasks/$id/estimate", ['minutes' => 45]);
        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame('A duration is 5, 15 or 30 minutes, 1 or 2 hours, or half a day, not 45 minutes.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', "/api/tasks/$id/estimate", ['minutes' => 45], ['HTTP_ACCEPT_LANGUAGE' => 'fr']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('Une durée vaut 5, 15 ou 30 minutes, 1 ou 2 heures, ou une demi-journée, pas 45 minutes.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', "/api/tasks/$id/estimate", ['minutes' => 'x']);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('POST', "/api/tasks/$id/estimate", ['minutes' => null]);
        self::assertResponseIsSuccessful();
        self::assertNull(Json::at(self::body($client), 'estimateMinutes'));
    }

    public function testAnotherUsersTaskIs404(): void
    {
        $client = self::signedInClient();
        $id = self::create($client, 'Secret');
        $client->loginUser(SecurityUser::fromUser(self::createUser()));

        foreach ([['GET', "/api/tasks/$id", []], ['PATCH', "/api/tasks/$id", ['title' => 'Mine']], ['POST', "/api/tasks/$id/complete", []], ['POST', "/api/tasks/$id/plan", ['when' => 'today']], ['POST', "/api/tasks/$id/plan", ['when' => 'today', 'withSubtasks' => true]], ['DELETE', "/api/tasks/$id", []], ['GET', "/api/tasks/$id/subtasks", []], ['POST', "/api/tasks/$id/subtasks", ['title' => 'Mine']], ['POST', "/api/tasks/$id/parent", ['parentId' => null]], ['POST', "/api/tasks/$id/estimate", ['minutes' => 60]]] as [$method, $url, $payload]) {
            $client->jsonRequest($method, $url, $payload);
            self::assertResponseStatusCodeSame(404, "$method $url");
        }
    }

    public function testListsAnswer200(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Thought', ['plan' => 'tomorrow']);

        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertResponseIsSuccessful();
        self::assertSame('2026-10-06', Json::string(self::body($client), 'date'));

        $client->jsonRequest('GET', '/api/tasks/upcoming?from=2026-10-07');
        self::assertResponseIsSuccessful();
        self::assertSame('Thought', Json::string(self::body($client), 'tasks', 0, 'title'));

        $client->jsonRequest('GET', '/api/tasks/upcoming?from=soon');
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertResponseIsSuccessful();
        self::assertCount(1, self::body($client));

        $client->jsonRequest('GET', '/api/matrix');
        self::assertResponseIsSuccessful();
        self::assertCount(1, self::body($client));
    }

    public function testTodayHasNoNextWithoutAdhdMode(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Vet', ['plan' => 'today']);

        $client->jsonRequest('GET', '/api/tasks/today');

        self::assertSame(['date', 'today', 'earlier', 'done'], array_keys(self::body($client)));
    }

    public function testTodayHasNoLowEnergyWithoutAdhdMode(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Vet', ['plan' => 'today']);
        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => true]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('GET', '/api/tasks/today');

        self::assertSame(['date', 'today', 'earlier', 'done'], array_keys(self::body($client)));
    }

    public function testTodayCarriesLowEnergyInAdhdModeUntilMidnight(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('PATCH', '/api/me/settings', ['adhdMode' => true]);
        $water = self::create($client, 'Water', ['plan' => 'today', 'quadrant' => 'do_first']);
        $seed = self::create($client, 'Seed', ['plan' => 'today']);
        $client->jsonRequest('POST', "/api/tasks/$seed/estimate", ['minutes' => 5]);
        self::assertResponseIsSuccessful();

        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertFalse(self::body($client)['lowEnergy']);
        self::assertSame($water, Json::string(self::body($client), 'next', 0, 'task', 'id'));

        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => true]);
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertTrue(self::body($client)['lowEnergy']);
        self::assertSame([$seed, $water], array_column(array_column(Json::array(self::body($client), 'next'), 'task'), 'id'));
        self::assertSame(['small', 'do_first'], array_column(Json::array(self::body($client), 'next'), 'reason'));

        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => false]);
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertFalse(self::body($client)['lowEnergy']);
        self::assertSame($water, Json::string(self::body($client), 'next', 0, 'task', 'id'));

        $client->jsonRequest('PUT', '/api/me/low-energy', ['on' => true]);
        self::freezeAt('2026-10-06 22:00 UTC');
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertFalse(self::body($client)['lowEnergy']);
        self::assertSame('do_first', Json::string(self::body($client), 'next', 0, 'reason'));
    }

    public function testTodaySuggestsNextUpInAdhdMode(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Secret', ['plan' => 'today', 'dueOn' => '2026-10-06']);
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('PATCH', '/api/me/settings', ['adhdMode' => true]);
        self::assertResponseIsSuccessful();
        $id = self::create($client, 'Vet', ['plan' => 'today', 'dueOn' => '2026-10-06']);

        $client->jsonRequest('GET', '/api/tasks/today');

        $body = self::body($client);
        self::assertCount(1, Json::array($body, 'next'));
        self::assertSame([$id, 'due', '2026-10-06'], [Json::string($body, 'next', 0, 'task', 'id'), Json::string($body, 'next', 0, 'reason'), Json::string($body, 'next', 0, 'dueOn')]);
        self::assertArrayHasKey('parentTitle', Json::array($body, 'next', 0, 'task'));
    }

    public function testATaskPlannedTodayInParisIsListedInTodayNotEarlier(): void
    {
        self::freezeAt('2026-10-06 22:30 UTC');
        $client = self::signedInClient();
        self::create($client, 'Planned today', ['plan' => 'today']);
        self::create($client, 'Planned yesterday', ['plan' => 'date', 'planDate' => '2026-10-06']);

        $client->jsonRequest('GET', '/api/tasks/today');

        self::assertSame('2026-10-07', Json::string(self::body($client), 'date'));
        self::assertSame(['Planned today'], array_column(Json::array(self::body($client), 'today'), 'title'));
        self::assertSame(['Planned yesterday'], array_column(Json::array(self::body($client), 'earlier'), 'title'));
    }

    public function testMoveOverdueToToday(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Last week', ['plan' => 'date', 'planDate' => '2026-09-29']);

        $client->jsonRequest('POST', '/api/tasks/overdue/plan-today');

        self::assertResponseIsSuccessful();
        self::assertSame(['moved' => 1], self::body($client));
    }

    public function testSpreadEarlierTasks(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Last week', ['plan' => 'date', 'planDate' => '2026-09-29']);

        $client->jsonRequest('POST', '/api/tasks/earlier/spread');

        self::assertResponseIsSuccessful();
        self::assertSame(['moved' => 1], self::body($client));
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertSame([], Json::array(self::body($client), 'earlier'));

        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('POST', '/api/tasks/earlier/spread');
        self::assertSame(['moved' => 0], self::body($client));
    }

    public function testWrapUpDay(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('GET', '/api/player');
        $before = Json::decode((string) $client->getResponse()->getContent());
        $moved = self::create($client, 'Water', ['plan' => 'today']);
        self::create($client, 'Rent', ['plan' => 'today', 'dueOn' => '2026-10-06']);

        $client->jsonRequest('POST', '/api/tasks/today/wrap-up');

        self::assertResponseIsSuccessful();
        self::assertSame(['date' => '2026-10-06', 'ids' => [$moved]], self::body($client));
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertSame(['Rent'], array_column(Json::array(self::body($client), 'today'), 'title'));
        $client->jsonRequest('GET', '/api/player');
        self::assertSame($before, Json::decode((string) $client->getResponse()->getContent()));

        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('POST', '/api/tasks/today/wrap-up');
        self::assertSame(['date' => '2026-10-06', 'ids' => []], self::body($client));
    }

    public function testWrapUpDayRefusesCrossSiteRequests(): void
    {
        $client = self::signedInClient();
        self::create($client, 'Water', ['plan' => 'today']);

        $client->jsonRequest('POST', '/api/tasks/today/wrap-up', server: ['HTTP_SEC_FETCH_SITE' => 'cross-site']);

        self::assertResponseStatusCodeSame(403);
        $client->jsonRequest('GET', '/api/tasks/today');
        self::assertSame(['Water'], array_column(Json::array(self::body($client), 'today'), 'title'));
    }

    public function testReorderQuadrant(): void
    {
        $client = self::signedInClient();
        $first = self::create($client, 'First', ['quadrant' => 'do_first']);
        $second = self::create($client, 'Second', ['quadrant' => 'do_first']);

        $client->jsonRequest('PUT', '/api/matrix/do_first/order', ['ids' => [$second, $first]]);
        self::assertResponseStatusCodeSame(204);

        $client->jsonRequest('GET', '/api/matrix');
        self::assertSame(['First' => 1, 'Second' => 0], array_column(self::body($client), 'rank', 'title'));

        $client->jsonRequest('PUT', '/api/matrix/do_first/order', ['ids' => ['not-a-ulid']]);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('PUT', '/api/matrix/urgent/order', ['ids' => []]);
        self::assertResponseStatusCodeSame(404);
    }

    public function testBrainDump(): void
    {
        $client = self::signedInClient();
        $client->jsonRequest('GET', '/api/player');
        $before = Json::decode((string) $client->getResponse()->getContent());

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => "Vet\n\nStamps\nSam"]);

        self::assertResponseStatusCodeSame(201);
        $tasks = self::body($client);
        self::assertSame(['Vet', 'Stamps', 'Sam'], array_column($tasks, 'title'));
        self::assertSame([null, null, null], array_column($tasks, 'projectId'));
        self::assertSame([null, null, null], array_column($tasks, 'plannedOn'));
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame(['Sam', 'Stamps', 'Vet'], array_column(self::body($client), 'title'));
        $client->jsonRequest('GET', '/api/player');
        self::assertSame($before, Json::decode((string) $client->getResponse()->getContent()));

        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], self::body($client));
    }

    public function testInvalidBrainDumpsAre422AndCreateNothing(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => " \n "]);
        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame('Write at least one thought.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => implode("\n", array_map(static fn (int $i): string => "Thought $i", range(1, 101)))]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('Up to 100 thoughts at a time. Save these in two goes.', Json::string(self::body($client), 'detail'));

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => str_repeat('a', 50001)]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('text', Json::string(self::body($client), 'violations', 0, 'propertyPath'));

        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], self::body($client));
    }

    public function testABodyOverOneMebibyteIsRefusedBeforeItIsDecoded(): void
    {
        $client = self::signedInClient();
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];

        $client->request('POST', '/api/tasks/brain-dump', server: $server, content: '{"text":"Vet","pad":"'.str_repeat('a', 1_048_576).'"}');
        self::assertResponseStatusCodeSame(413);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertSame('This is too large to send: the limit is 1 MiB.', Json::string(self::body($client), 'detail'));
        $client->request('POST', '/api/tasks', server: $server, content: str_repeat('[', 1_048_577));
        self::assertResponseStatusCodeSame(413);
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([], self::body($client));

        $client->request('POST', '/api/tasks/brain-dump', server: $server, content: (string) json_encode(['text' => str_repeat('😀', 50000)]));
        self::assertResponseStatusCodeSame(201);
    }

    public function testControlCharactersAreRemovedAndNeverCutAText(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/tasks', ['title' => "a\0b", 'notes' => "one\0\r\n\ttwo\u{0085}"]);
        self::assertResponseStatusCodeSame(201);
        $task = self::body($client);
        $id = Json::string($task, 'id');
        self::assertSame(['ab', "one\r\n\ttwo"], [$task['title'], $task['notes']]);
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame(['ab'], array_column(self::body($client), 'title'));
        self::assertSame(["one\r\n\ttwo"], array_column(self::body($client), 'notes'));

        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => "c \0 d\0e", 'notes' => "x\0\n\ty"]);
        self::assertSame(['c de', "x\n\ty"], [Json::at(self::body($client), 'title'), Json::at(self::body($client), 'notes')]);
        $client->jsonRequest('POST', "/api/tasks/$id/subtasks", ['title' => "st\0ep"]);
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame(['c de', 'step'], array_column(self::body($client), 'title'));
        self::assertSame(["x\n\ty", null], array_column(self::body($client), 'notes'));

        $client->jsonRequest('POST', '/api/tasks', ['title' => " \0\u{0001} "]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('Give the task a title.', Json::string(self::body($client), 'detail'));
        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'c de', 'notes' => "\0 \u{001F}"]);
        self::assertNull(Json::at(self::body($client), 'notes'));
    }

    public function testABrainDumpIsCleanedLineByLine(): void
    {
        $client = self::signedInClient();
        $long = str_repeat('a', 200);

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => "a\0b\n\0\n$long\0\n{$long}b\0c"]);

        self::assertResponseStatusCodeSame(201);
        self::assertSame(['ab', $long, $long], array_column(self::body($client), 'title'));
        self::assertSame([null, null, "{$long}bc"], array_column(self::body($client), 'notes'));
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertSame([$long, $long, 'ab'], array_column(self::body($client), 'title'));

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => "\0\n\u{0001}"]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('Write at least one thought.', Json::string(self::body($client), 'detail'));
        $client->jsonRequest('GET', '/api/tasks/inbox');
        self::assertCount(3, self::body($client));
    }

    #[TestWith(['/api/tasks/upcoming?from=%FF'])]
    #[TestWith(['/api/tasks/done?before=%FF'])]
    public function testARefusedValueThatIsNotUtf8IsStillAProblem(string $url): void
    {
        $client = self::signedInClient();

        $client->request('GET', $url);

        self::assertResponseStatusCodeSame(422);
        self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
        self::assertStringContainsString("\u{FFFD}", Json::string(self::body($client), 'detail'));
    }

    public function testSignedOutBrainDumpIs401(): void
    {
        $client = self::createClient();

        $client->jsonRequest('POST', '/api/tasks/brain-dump', ['text' => 'Vet']);

        self::assertResponseStatusCodeSame(401);
    }

    public function testWritesCanAskForRefreshedLists(): void
    {
        $client = self::signedInClient();

        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Vet'], ['HTTP_X_REFRESH' => json_encode(['/api/tasks/inbox', 'https://evil.example/'])]);

        self::assertResponseStatusCodeSame(200);
        self::assertResponseHeaderSame('X-Refreshed', '1');
        $body = self::body($client);
        self::assertSame('Vet', Json::string($body, 'data', 'title'));
        self::assertSame(['/api/tasks/inbox'], array_keys(Json::array($body, 'refreshed')));
        self::assertSame('Vet', Json::string($body, 'refreshed', '/api/tasks/inbox', 0, 'title'));
    }

    /**
     * @param array<string, string> $payload
     */
    private static function create(KernelBrowser $client, string $title, array $payload = []): string
    {
        $client->jsonRequest('POST', '/api/tasks', ['title' => $title, ...$payload]);
        self::assertResponseStatusCodeSame(201, (string) $client->getResponse()->getContent());

        return Json::string(self::body($client), 'id');
    }

    /**
     * @return array<mixed>
     */
    private static function body(KernelBrowser $client): array
    {
        return Json::decode((string) $client->getResponse()->getContent());
    }
}
