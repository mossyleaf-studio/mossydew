<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Domain\Identity\User;
use App\Domain\Planning\Task;
use App\Domain\Shared\Day;
use App\Infrastructure\Persistence\Doctrine\DoctrineBatchSlot;
use App\Infrastructure\Security\SecurityUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\OpensAnotherConnection;
use App\Tests\Support\SignsInClient;
use App\Tests\Support\SuperProductivityBackups;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\PostPersistEventArgs;
use Doctrine\ORM\Events;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Uid\Ulid;

final class PublicApiTest extends WebTestCase
{
    use FreezesClock;
    use OpensAnotherConnection;
    use SignsInClient;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testTokensAreShownOnceNamedAndRevokedOneByOne(): void
    {
        $client = self::signedInClient();

        $first = self::issue($client, 'MossyTrunk');
        $second = self::issue($client, 'Script');
        self::assertMatchesRegularExpression('/^mdp_[0-9a-f]{48}$/', Json::string($first, 'token'));

        $client->jsonRequest('POST', '/api/tokens', ['name' => ' mossytrunk ']);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', '/api/tokens', ['name' => '  ']);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', '/api/tokens', ['name' => "\u{00A0}"]);
        self::assertResponseStatusCodeSame(422);

        $client->jsonRequest('GET', '/api/tokens');
        self::assertSame(['MossyTrunk', 'Script'], array_column(self::body($client), 'name'));
        self::assertStringNotContainsString('mdp_', (string) $client->getResponse()->getContent());

        $client->jsonRequest('DELETE', '/api/tokens/'.Json::string($first, 'apiToken', 'id'));
        self::assertResponseStatusCodeSame(204);
        $client->getCookieJar()->clear();
        self::call($client, Json::string($first, 'token'), 'GET', '/api/v1/projects');
        self::assertResponseStatusCodeSame(401);
        self::call($client, Json::string($second, 'token'), 'GET', '/api/v1/projects');
        self::assertResponseIsSuccessful();
    }

    public function testAnotherUsersTokenCannotBeRevoked(): void
    {
        $client = self::signedInClient();
        $id = Json::string(self::issue($client, 'Mine'), 'apiToken', 'id');
        $client->loginUser(SecurityUser::fromUser(self::createUser()));

        $client->jsonRequest('DELETE', "/api/tokens/$id");

        self::assertResponseStatusCodeSame(404);
    }

    public function testBodiesOverTheLimitRunNothing(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $client->jsonRequest('POST', '/api/widget/token');
        $device = Json::string(self::body($client), 'token');
        $client->getCookieJar()->clear();
        $create = ['op' => 'create', 'title' => 'Long', 'notes' => str_repeat('é', 50000)];

        self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Too large', 'pad' => str_repeat('a', 1_048_576)]);
        self::assertResponseStatusCodeSame(413);
        self::call($client, $device, 'POST', '/widget/tasks/01ARZ3NDEKTSV4RRFFQ69G5FAV/complete', ['pad' => str_repeat('a', 1_048_576)]);
        self::assertResponseStatusCodeSame(413);
        self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [$create], 'pad' => str_repeat('a', 16_777_216)]);
        self::assertResponseStatusCodeSame(413);
        self::assertSame([], self::call($client, $token, 'GET', '/api/v1/tasks'));

        self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Long', 'notes' => str_repeat('é', 50000)]);
        self::assertResponseStatusCodeSame(201);
        $batch = self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => array_fill(0, 200, ['op' => 'create', 'title' => 'Long', 'notes' => str_repeat('a', 6000)])]);
        self::assertResponseIsSuccessful();
        self::assertSame(array_fill(0, 200, 201), array_column(Json::decode((string) json_encode($batch['results'] ?? null)), 'status'));
    }

    public function testEachTokenKindOpensOnlyItsOwnRoutes(): void
    {
        $client = self::signedInClient();
        $api = self::token($client);
        $client->jsonRequest('POST', '/api/widget/token');
        $device = Json::string(self::body($client), 'token');
        $client->getCookieJar()->clear();

        foreach ([null, 'mdp_unknown', $device] as $token) {
            self::call($client, $token, 'GET', '/api/v1/projects');
            self::assertResponseStatusCodeSame(401);
        }
        foreach (['/widget/today', '/api/tasks/inbox', '/api/tokens'] as $url) {
            self::call($client, $api, 'GET', $url);
            self::assertResponseStatusCodeSame(401, $url);
        }
    }

    public function testAWriteNeverRefreshesTheSessionApi(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);

        $client->request('POST', '/api/v1/tasks', server: ['HTTP_AUTHORIZATION' => "Bearer $token", 'CONTENT_TYPE' => 'application/json', 'HTTP_X_REFRESH' => '["/api/player"]'], content: '{"title":"Pack"}');

        self::assertResponseStatusCodeSame(201);
        self::assertArrayNotHasKey('refreshed', self::body($client));
    }

    public function testABatchDoesWhatTheSameCallsDoOneByOne(): void
    {
        $client = self::createClient();
        $outcomes = [];
        foreach (['one by one', 'batch'] as $way) {
            self::freezeAt('2026-10-06 08:00 UTC');
            $user = SecurityUser::fromUser(self::createUser());
            $client->loginUser($user);
            $token = self::token($client);
            $ids = [];
            foreach (['edit', 'complete', 'reopen', 'delete'] as $title) {
                $ids[$title] = Json::string(self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => $title, 'plannedOn' => '2026-10-06', 'externalId' => $title]), 'id');
            }
            self::call($client, $token, 'POST', "/api/v1/tasks/{$ids['reopen']}/complete");
            self::freezeAt('2026-10-06 09:00 UTC');
            $create = ['title' => 'new', 'notes' => 'Moss', 'externalId' => 'new'];

            if ('batch' === $way) {
                $results = Json::array(self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [
                    ['op' => 'create'] + $create,
                    ['op' => 'edit', 'id' => $ids['edit'], 'title' => 'edited', 'plannedOn' => null],
                    ['op' => 'complete', 'id' => $ids['complete']],
                    ['op' => 'reopen', 'id' => $ids['reopen']],
                    ['op' => 'delete', 'id' => $ids['delete']],
                ]]), 'results');
                self::assertSame([201, 200, 200, 200, 204], array_column($results, 'status'));
                $answers = array_column($results, 'task');
                self::assertNull(Json::at($results, 4, 'task'));
            } else {
                $answers = [
                    self::call($client, $token, 'POST', '/api/v1/tasks', $create),
                    self::call($client, $token, 'PATCH', "/api/v1/tasks/{$ids['edit']}", ['title' => 'edited', 'plannedOn' => null]),
                    self::call($client, $token, 'POST', "/api/v1/tasks/{$ids['complete']}/complete"),
                    self::call($client, $token, 'POST', "/api/v1/tasks/{$ids['reopen']}/reopen"),
                    null,
                ];
                self::call($client, $token, 'DELETE', "/api/v1/tasks/{$ids['delete']}");
            }

            $changes = self::call($client, $token, 'GET', '/api/v1/tasks/changes?since='.rawurlencode('2026-10-06T08:30:00+00:00'));
            $client->loginUser($user);
            $client->jsonRequest('GET', '/api/player');
            $player = self::body($client);
            $client->jsonRequest('GET', '/api/greenhouse');
            $outcomes[$way] = [
                array_map(self::withoutId(...), $answers),
                array_map(self::withoutId(...), Json::array($changes, 'changed')),
                array_column(Json::array($changes, 'deleted'), 'externalId'),
                $player,
                Json::at(self::body($client), 'dew'),
            ];
            $client->getCookieJar()->clear();
        }

        self::assertEquals($outcomes['one by one'], $outcomes['batch']);
    }

    public function testARefusedOperationSavesNothingAndStopsNothing(): void
    {
        $client = self::createClient();
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $theirs = Json::string(self::call($client, self::token($client), 'POST', '/api/v1/tasks', ['title' => 'Theirs']), 'id');
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $client->jsonRequest('PATCH', '/api/me/settings', ['language' => 'fr']);
        $token = self::token($client);
        $client->getCookieJar()->clear();
        $task = Json::string(self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Water']), 'id');
        $done = Json::string(self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Done']), 'id');
        self::call($client, $token, 'POST', "/api/v1/tasks/$done/complete");
        $unknown = (string) new Ulid();
        $long = str_repeat('a', 300);
        $client->disableReboot();
        self::getContainer()->get(EntityManagerInterface::class)->getEventManager()->addEventListener(Events::postPersist, new class {
            public function postPersist(PostPersistEventArgs $event): void
            {
                $entity = $event->getObject();
                if ($entity instanceof Task && 'boom' === $entity->title()) {
                    throw new \RuntimeException('boom');
                }
            }
        });

        $results = Json::array(self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [
            ['op' => 'create', 'title' => 'A'],
            ['op' => 'edit', 'id' => $task, 'title' => 'Renamed', 'projectId' => $unknown],
            ['op' => 'create', 'title' => 'B'],
            ['op' => 'edit', 'id' => $theirs, 'title' => 'Mine'],
            ['op' => 'complete', 'id' => $unknown],
            ['op' => 'delete', 'id' => 'changes'],
            ['op' => 'reopen'],
            ['op' => 'create', 'title' => $long],
            ['op' => 'complete', 'id' => $done],
            ['op' => 'archive', 'id' => $task],
            'create',
            ['op' => 'create', 'title' => 'boom'],
            ['op' => 'create', 'title' => 'C'],
            ['op' => 'complete', 'id' => $task],
        ]]), 'results');

        self::assertResponseIsSuccessful();
        self::assertSame([201, 404, 201, 404, 404, 404, 404, 422, 422, 422, 422, 500, 201, 200], array_column($results, 'status'));
        self::assertSame(['title' => 'Une erreur est survenue', 'status' => 500, 'detail' => 'Cette opération a échoué et n’a pas été enregistrée.'], Json::at($results, 11, 'problem'));
        self::assertSame('Impossible', Json::at($results, 9, 'problem', 'title'));
        $titles = array_column(self::call($client, $token, 'GET', '/api/v1/tasks'), 'title');
        self::assertEqualsCanonicalizing(['Water', 'Done', 'A', 'B', 'C'], $titles);

        foreach ([1 => ['PATCH', "/api/v1/tasks/$task", ['projectId' => $unknown]], 7 => ['POST', '/api/v1/tasks', ['title' => $long]], 8 => ['POST', "/api/v1/tasks/$done/complete", null]] as $number => [$method, $url, $body]) {
            self::call($client, $token, $method, $url, $body);
            $single = self::body($client);
            foreach (['title', 'status', 'detail'] as $key) {
                self::assertSame(Json::at($single, $key), Json::at($results, $number, 'problem', $key), "$number $key");
            }
        }
    }

    public function testADayOutOfRangeIsRefusedAndOneAlreadyHeldCanBeSentBack(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $task = Json::string(self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Vet']), 'id');

        $results = Json::array(self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [
            ['op' => 'create', 'title' => 'Far', 'dueOn' => '2100-01-01'],
            ['op' => 'edit', 'id' => $task, 'title' => 'Renamed', 'plannedOn' => '1999-12-31'],
        ]]), 'results');
        self::assertSame([422, 422], array_column($results, 'status'));
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$task", ['dueOn' => '9999-12-31']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['Vet', null, null], [Json::at(self::stored($task), 'title'), Json::at(self::stored($task), 'plannedOn'), Json::at(self::stored($task), 'dueOn')]);

        $before = self::stored($task);
        foreach ([['plannedOn' => '2100-01-01'], ['plannedOn' => '2026-10-07', 'dueOn' => '9999-12-31']] as $days) {
            self::call($client, $token, 'PUT', "/api/v1/tasks/$task", ['title' => 'Renamed', 'notes' => 'New', ...$days]);
            self::assertResponseStatusCodeSame(422);
            self::assertSame($before, self::stored($task));
        }

        self::getContainer()->get(EntityManagerInterface::class)->getConnection()->executeStatement("UPDATE task SET planned_on = '9999-12-31', due_on = '0001-01-01' WHERE id = ?", [Ulid::fromString($task)->toRfc4122()]);
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$task", ['title' => 'Renamed', 'plannedOn' => '9999-12-31', 'dueOn' => '0001-01-01']);
        self::assertResponseIsSuccessful();
        self::call($client, $token, 'PUT', "/api/v1/tasks/$task", ['title' => 'Vet', 'plannedOn' => '9999-12-31', 'dueOn' => '0001-01-01']);
        self::assertResponseIsSuccessful();
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$task", ['plannedOn' => '2026-10-07', 'dueOn' => null]);
        self::assertResponseIsSuccessful();
    }

    public function testABadEnvelopeAppliesNothing(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $create = ['op' => 'create', 'title' => 'A'];

        foreach ([[], ['operations' => []], ['operations' => null], ['operations' => 'create'], ['operations' => ['first' => $create]], ['operations' => array_fill(0, 201, $create)]] as $number => $body) {
            self::call($client, $token, 'POST', '/api/v1/tasks/batch', $body);
            self::assertResponseStatusCodeSame(422, "body $number");
        }
        self::assertSame([], self::call($client, $token, 'GET', '/api/v1/tasks'));
    }

    public function testASecondBatchOfTheSameUserIsRefusedWhileOneRuns(): void
    {
        $client = self::createClient();
        $user = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $first = self::token($client, 'MossyTrunk');
        $second = self::token($client, 'Script');
        $client->jsonRequest('PATCH', '/api/me/settings', ['language' => 'fr']);
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $theirs = self::token($client);
        $client->getCookieJar()->clear();
        $batch = ['operations' => [['op' => 'create', 'title' => 'A']]];
        $other = self::otherConnection();
        self::assertTrue(self::holdBatchSlot($other, $user));

        foreach ([$first, $second] as $token) {
            self::call($client, $token, 'POST', '/api/v1/tasks/batch', $batch);
            self::assertResponseStatusCodeSame(422);
            self::assertResponseHeaderSame('Content-Type', 'application/problem+json');
            self::assertSame('Un lot est déjà en cours. Renvoyez celui-ci une fois qu’il sera terminé.', Json::string(Json::decode((string) $client->getResponse()->getContent()), 'detail'));
        }
        self::assertSame([], self::call($client, $first, 'GET', '/api/v1/tasks'));
        self::call($client, $theirs, 'POST', '/api/v1/tasks/batch', $batch);
        self::assertResponseIsSuccessful();
        self::call($client, $first, 'POST', '/api/v1/tasks', ['title' => 'Alone']);
        self::assertResponseStatusCodeSame(201);
        $client->loginUser(SecurityUser::fromUser($user));
        $client->jsonRequest('POST', '/api/imports/super-productivity', SuperProductivityBackups::sample());
        self::assertResponseIsSuccessful();
        $client->getCookieJar()->clear();

        $other->close();
        self::call($client, $first, 'POST', '/api/v1/tasks/batch', $batch);
        self::assertResponseIsSuccessful();
        self::assertTrue(self::holdBatchSlot(self::otherConnection(), $user));
    }

    public function testABatchWithTooManyValuesIsRefusedLikeTooManyOperations(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $create = ['op' => 'create', 'title' => 'A'];
        self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => array_fill(0, 201, $create)]);
        $refusal = (string) $client->getResponse()->getContent();

        $padded = static fn (int $items): array => ['operations' => [$create], 'pad' => array_fill(0, $items, 0)];
        self::call($client, $token, 'POST', '/api/v1/tasks/batch', $padded(10_000));
        self::assertResponseStatusCodeSame(422);
        self::assertSame(self::withoutTrace($refusal), self::withoutTrace((string) $client->getResponse()->getContent()));
        foreach ([array_fill(0, 10_001, []), array_fill(0, 10_001, new \stdClass())] as $pad) {
            self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [$create], 'pad' => $pad]);
            self::assertResponseStatusCodeSame(422);
        }
        $client->request('POST', '/api/v1/tasks/batch', server: ['CONTENT_TYPE' => 'Application/JSON', 'HTTP_AUTHORIZATION' => "Bearer $token"], content: (string) json_encode($padded(10_000)));
        self::assertResponseStatusCodeSame(422);
        self::assertSame([], self::call($client, $token, 'GET', '/api/v1/tasks'));

        self::call($client, $token, 'POST', '/api/v1/tasks/batch', $padded(9_995));
        self::assertResponseIsSuccessful();
        $results = self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [
            ['op' => 'create', 'title' => str_repeat(',[{', 60), 'notes' => str_repeat(',[{"\\', 10_000)],
        ], 'pad' => str_repeat('é,[{"\\', 800_000)]);
        self::assertResponseIsSuccessful();
        self::assertSame([201], array_column(Json::array($results, 'results'), 'status'));
    }

    #[TestWith(['{"operations":[{"op":"create","title":"A"}]', 'application/json'])]
    #[TestWith(['{"operations":[{"op":"create","title":"A"}],"pad":"', 'application/json'])]
    #[TestWith(['', 'application/json'])]
    #[TestWith(['not even JSON', 'application/vnd.mossy+json'])]
    #[TestWith(['<response><operations><op>create</op><title>A</title></operations></response>', 'application/xml'])]
    #[TestWith(['not even JSON', 'application/JSON'])]
    #[TestWith(['<response><operations><op>create</op><title>A</title></operations></response>', 'text/XML'])]
    #[TestWith(['<response><operations><op>create</op><title>A</title></operations></response>', 'application/x+wbxml'])]
    public function testABatchThatIsNotJsonIsRefusedBeforeItIsDecoded(string $content, string $type): void
    {
        $client = self::signedInClient();
        $token = self::token($client);

        $client->request('POST', '/api/v1/tasks/batch', server: ['CONTENT_TYPE' => $type, 'HTTP_ACCEPT' => 'application/json', 'HTTP_AUTHORIZATION' => "Bearer $token"], content: $content);

        self::assertResponseStatusCodeSame(400);
        self::assertSame([], self::call($client, $token, 'GET', '/api/v1/tasks'));
    }

    public function testSendingCreatesAgainKeepsEachTaskOnce(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $batch = ['operations' => [['op' => 'create', 'title' => 'A', 'externalId' => 'a'], ['op' => 'create', 'title' => 'B', 'externalId' => 'b']]];

        $first = self::call($client, $token, 'POST', '/api/v1/tasks/batch', $batch);
        self::assertSame($first, self::call($client, $token, 'POST', '/api/v1/tasks/batch', $batch));
        self::assertCount(2, self::call($client, $token, 'GET', '/api/v1/tasks'));
    }

    #[Group('timing')]
    public function testTwoHundredCreatesStayWellUnderTheClientsTimeout(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $operations = array_map(static fn (int $number): array => ['op' => 'create', 'title' => "Task $number", 'externalId' => "task-$number"], range(1, 200));

        $start = hrtime(true);
        $results = Json::array(self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => $operations]), 'results');

        self::assertLessThan(5.0, (hrtime(true) - $start) / 1e9);
        self::assertSame(array_fill(0, 200, 201), array_column($results, 'status'));
    }

    public function testAnAppManagesTasksWithoutASession(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $client->jsonRequest('POST', '/api/projects', ['name' => 'Fair', 'color' => 'berry']);
        $project = Json::string(self::body($client), 'id');
        $client->getCookieJar()->clear();

        self::assertSame([['id' => $project, 'name' => 'Fair', 'color' => 'berry']], self::call($client, $token, 'GET', '/api/v1/projects'));

        $task = self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Pack', 'notes' => 'Boxes', 'projectId' => $project, 'plannedOn' => '2026-10-08', 'dueOn' => '2026-10-09', 'externalId' => 'event-1']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['Pack', 'Boxes', $project, '2026-10-08', '2026-10-09', 'event-1', false], array_map(static fn (string $key): mixed => Json::at($task, $key), ['title', 'notes', 'projectId', 'plannedOn', 'dueOn', 'externalId', 'done']));
        $id = Json::string($task, 'id');

        $again = self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'Pack twice', 'externalId' => 'event-1']);
        self::assertSame($id, Json::string($again, 'id'));
        self::assertCount(1, self::call($client, $token, 'GET', '/api/v1/tasks'));

        $edited = self::call($client, $token, 'PUT', "/api/v1/tasks/$id", ['title' => 'Pack all', 'plannedOn' => '2026-10-07']);
        self::assertSame(['Pack all', null, null, '2026-10-07', null], array_map(static fn (string $key): mixed => Json::at($edited, $key), ['title', 'notes', 'projectId', 'plannedOn', 'dueOn']));
        self::assertNull(Json::at(self::call($client, $token, 'PUT', "/api/v1/tasks/$id", ['title' => 'Pack all']), 'plannedOn'));
        self::call($client, $token, 'PUT', "/api/v1/tasks/$id", ['title' => 'Pack all', 'projectId' => $project]);

        self::assertTrue(Json::at(self::call($client, $token, 'POST', "/api/v1/tasks/$id/complete"), 'done'));
        self::assertCount(1, self::call($client, $token, 'GET', "/api/v1/tasks?state=done&project=$project&externalId=event-1"));
        self::assertSame([], self::call($client, $token, 'GET', '/api/v1/tasks?state=open'));
        self::assertFalse(Json::at(self::call($client, $token, 'POST', "/api/v1/tasks/$id/reopen"), 'done'));
        self::assertSame($id, Json::string(self::call($client, $token, 'GET', "/api/v1/tasks/$id"), 'id'));

        self::call($client, $token, 'GET', '/api/v1/tasks?state=later');
        self::assertResponseStatusCodeSame(422);

        self::call($client, $token, 'DELETE', "/api/v1/tasks/$id");
        self::assertResponseStatusCodeSame(204);
        self::call($client, $token, 'GET', "/api/v1/tasks/$id");
        self::assertResponseStatusCodeSame(404);
    }

    public function testEditingKeepsTheRecurrence(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Water', 'plan' => 'today']);
        $id = Json::string(self::body($client), 'id');
        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water', 'recurrence' => ['interval' => 1, 'unit' => 'week']]);

        self::call($client, $token, 'PUT', "/api/v1/tasks/$id", ['title' => 'Water well', 'plannedOn' => '2026-10-06']);
        self::call($client, $token, 'POST', "/api/v1/tasks/$id/complete");

        self::assertCount(1, self::call($client, $token, 'GET', '/api/v1/tasks?state=open'));
    }

    public function testExternalIdsArePerAppAndOtherUsersSeeNothing(): void
    {
        $client = self::signedInClient();
        $mine = self::token($client);
        $other = self::token($client, 'Script');
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $stranger = self::token($client);
        $client->getCookieJar()->clear();

        $id = Json::string(self::call($client, $mine, 'POST', '/api/v1/tasks', ['title' => 'A', 'externalId' => 'x']), 'id');
        self::assertNotSame($id, Json::string(self::call($client, $other, 'POST', '/api/v1/tasks', ['title' => 'B', 'externalId' => 'x']), 'id'));
        self::assertNull(Json::at(self::call($client, $other, 'GET', "/api/v1/tasks/$id"), 'externalId'));

        self::assertSame([], self::call($client, $stranger, 'GET', '/api/v1/tasks'));
        foreach ([['GET', ''], ['PUT', ''], ['PATCH', ''], ['DELETE', ''], ['POST', '/complete'], ['POST', '/reopen']] as [$method, $action]) {
            self::call($client, $stranger, $method, "/api/v1/tasks/$id$action", \in_array($method, ['PUT', 'PATCH'], true) ? ['title' => 'Mine'] : null);
            self::assertResponseStatusCodeSame(404, "$method $action");
        }
    }

    public function testChangesReportWhatHappenedInTheApp(): void
    {
        $client = self::createClient();
        $user = SecurityUser::fromUser(self::createUser());
        $client->loginUser($user);
        $token = self::token($client);
        $client->jsonRequest('POST', '/api/projects', ['name' => 'Fair', 'color' => 'berry']);
        $project = Json::string(self::body($client), 'id');
        $ids = [];
        foreach (['done', 'gone', 'filed', 'still'] as $title) {
            $client->jsonRequest('POST', '/api/tasks', ['title' => $title, 'projectId' => 'filed' === $title ? $project : null]);
            $ids[$title] = Json::string(self::body($client), 'id');
        }
        $client->jsonRequest('POST', "/api/tasks/{$ids['gone']}/subtasks", ['title' => 'step']);
        $step = Json::string(self::body($client), 'id');

        $first = self::call($client, $token, 'GET', '/api/v1/tasks/changes');
        self::assertCount(5, Json::array($first, 'changed'));
        self::assertSame('2026-10-06T07:59:50+00:00', Json::string($first, 'cursor'));
        self::assertCount(5, Json::array(self::call($client, $token, 'GET', '/api/v1/tasks/changes?since='), 'changed'));

        self::freezeAt('2026-10-06 09:00 UTC');
        $client->loginUser($user);
        $client->jsonRequest('POST', "/api/tasks/{$ids['done']}/complete");
        $client->jsonRequest('POST', "/api/tasks/$step/complete");
        $client->jsonRequest('DELETE', "/api/tasks/{$ids['gone']}");
        $client->jsonRequest('DELETE', "/api/tasks/{$ids['still']}");
        $client->jsonRequest('DELETE', "/api/projects/$project");
        $client->getCookieJar()->clear();

        $changes = self::call($client, $token, 'GET', '/api/v1/tasks/changes?since='.rawurlencode('2026-10-06T11:00:00+02:00'));
        self::assertEqualsCanonicalizing([$ids['done'], $ids['filed']], array_column(Json::array($changes, 'changed'), 'id'));
        self::assertEqualsCanonicalizing([$ids['gone'], $step, $ids['still']], array_column(Json::array($changes, 'deleted'), 'id'));
        $completedAt = array_column(Json::array($changes, 'deleted'), 'completedAt', 'id');
        self::assertSame('2026-10-06T09:00:00+00:00', $completedAt[$step]);
        self::assertNull($completedAt[$ids['still']]);

        self::call($client, $token, 'GET', '/api/v1/tasks/changes?since=yesterday');
        self::assertResponseStatusCodeSame(422);
    }

    public function testAnAppCreatesProjectsOnceByName(): void
    {
        $client = self::signedInClient();
        $mine = self::token($client);
        $client->loginUser(SecurityUser::fromUser(self::createUser()));
        $stranger = self::token($client);
        $client->getCookieJar()->clear();

        $theirs = self::call($client, $stranger, 'POST', '/api/v1/projects', ['name' => 'Fair', 'color' => 'berry']);
        $project = self::call($client, $mine, 'POST', '/api/v1/projects', ['name' => 'Fair']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['Fair', 'moss'], [Json::at($project, 'name'), Json::at($project, 'color')]);
        self::assertNotSame(Json::at($theirs, 'id'), Json::at($project, 'id'));

        self::assertSame($project, self::call($client, $mine, 'POST', '/api/v1/projects', ['name' => ' fair ', 'color' => 'berry']));
        self::assertResponseStatusCodeSame(201);
        self::assertSame([$project], self::call($client, $mine, 'GET', '/api/v1/projects'));

        foreach ([['name' => ''], ['name' => '  '], ['name' => 'Other', 'color' => 'plaid'], ['name' => str_repeat('a', 200)]] as $body) {
            self::call($client, $mine, 'POST', '/api/v1/projects', $body);
            self::assertResponseStatusCodeSame(422, (string) json_encode($body));
        }
    }

    public function testTheRevisionRoundTripsForTheCallersOwnTasks(): void
    {
        $client = self::signedInClient();
        $mine = self::token($client);
        $other = self::token($client, 'Script');
        $client->getCookieJar()->clear();

        $task = self::call($client, $mine, 'POST', '/api/v1/tasks', ['title' => 'A', 'externalId' => 'x', 'externalRevision' => 'r1']);
        $id = Json::string($task, 'id');
        self::assertSame('r1', Json::at($task, 'externalRevision'));
        self::assertSame('r1', Json::at(self::call($client, $mine, 'POST', '/api/v1/tasks', ['title' => 'A', 'externalId' => 'x', 'externalRevision' => 'r9']), 'externalRevision'));
        self::assertSame('r2', Json::at(self::call($client, $mine, 'PATCH', "/api/v1/tasks/$id", ['externalRevision' => 'r2']), 'externalRevision'));
        self::call($client, $mine, 'PUT', "/api/v1/tasks/$id", ['title' => 'B']);
        self::assertSame(['r2'], array_column(self::call($client, $mine, 'GET', '/api/v1/tasks'), 'externalRevision'));
        self::assertSame(['r2'], array_column(Json::array(self::call($client, $mine, 'GET', '/api/v1/tasks/changes'), 'changed'), 'externalRevision'));

        self::assertNull(Json::at(self::call($client, $other, 'GET', "/api/v1/tasks/$id"), 'externalRevision'));
        foreach (['z', null] as $revision) {
            self::call($client, $other, 'PATCH', "/api/v1/tasks/$id", ['externalRevision' => $revision]);
            self::assertResponseStatusCodeSame(422);
        }
        self::call($client, $mine, 'POST', '/api/v1/tasks', ['title' => 'C', 'externalRevision' => 'r1']);
        self::assertResponseStatusCodeSame(422);
        foreach (['', str_repeat('r', 17), 3] as $revision) {
            self::call($client, $mine, 'PATCH', "/api/v1/tasks/$id", ['externalRevision' => $revision]);
            self::assertResponseStatusCodeSame(422);
        }
        self::assertNull(Json::at(self::call($client, $mine, 'PATCH', "/api/v1/tasks/$id", ['externalRevision' => null]), 'externalRevision'));
    }

    public function testPatchingChangesOnlyWhatIsSent(): void
    {
        $client = self::createClient();
        $user = SecurityUser::fromUser(self::createUser());
        $client->loginUser($user);
        $token = self::token($client);
        $client->jsonRequest('POST', '/api/projects', ['name' => 'Fair', 'color' => 'berry']);
        $project = Json::string(self::body($client), 'id');
        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Water', 'plan' => 'today', 'projectId' => $project]);
        $id = Json::string(self::body($client), 'id');
        $client->jsonRequest('PATCH', "/api/tasks/$id", ['title' => 'Water', 'notes' => 'Moss', 'projectId' => $project, 'dueOn' => '2026-10-09', 'recurrence' => ['interval' => 1, 'unit' => 'week']]);
        $client->jsonRequest('POST', "/api/tasks/$id/subtasks", ['title' => 'step']);
        $step = Json::string(self::body($client), 'id');
        $before = self::stored($id);

        $patched = self::call($client, $token, 'PATCH', "/api/v1/tasks/$id", ['title' => 'Water well']);
        self::assertSame('Water well', Json::at($patched, 'title'));
        self::assertSame(['title' => 'Water well'] + $before, self::stored($id));

        self::assertSame($id, Json::string(self::call($client, $token, 'PATCH', "/api/v1/tasks/$step", []), 'parentId'));
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$id");
        self::assertResponseIsSuccessful();

        $cleared = self::call($client, $token, 'PATCH', "/api/v1/tasks/$id", ['notes' => null, 'projectId' => null, 'plannedOn' => null, 'dueOn' => null]);
        self::assertSame([null, null, null, null], array_map(static fn (string $key): mixed => Json::at($cleared, $key), ['notes', 'projectId', 'plannedOn', 'dueOn']));
        $set = self::call($client, $token, 'PATCH', "/api/v1/tasks/$id", ['notes' => 'N', 'projectId' => $project, 'plannedOn' => '2026-10-07', 'dueOn' => '2026-10-08']);
        self::assertSame(['N', $project, '2026-10-07', '2026-10-08'], array_map(static fn (string $key): mixed => Json::at($set, $key), ['notes', 'projectId', 'plannedOn', 'dueOn']));

        foreach ([['title' => null], ['title' => ' '], ['title' => 'x', 'dueOn' => 'soon'], ['title' => 'x', 'externalRevision' => 'r']] as $body) {
            self::call($client, $token, 'PATCH', "/api/v1/tasks/$id", $body);
            self::assertResponseStatusCodeSame(422, (string) json_encode($body));
        }
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$step", ['title' => 'x', 'projectId' => null]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['Water well', 'step'], [self::stored($id)['title'], self::stored($step)['title']]);
    }

    public function testControlCharactersAreRemovedFromTitlesAndNames(): void
    {
        $client = self::signedInClient();
        $token = Json::string(self::issue($client, "Mossy\0Trunk"), 'token');
        $client->jsonRequest('GET', '/api/tokens');
        self::assertSame(['MossyTrunk'], array_column(self::body($client), 'name'));
        foreach (["Mossy\u{0001}Trunk", " \0 "] as $name) {
            $client->jsonRequest('POST', '/api/tokens', ['name' => $name]);
            self::assertResponseStatusCodeSame(422);
        }

        $client->jsonRequest('POST', '/api/projects', ['name' => "Fa\0ir", 'color' => 'berry']);
        self::assertSame('Fair', Json::at(self::body($client), 'name'));
        $id = Json::string(self::body($client), 'id');
        $client->jsonRequest('POST', '/api/projects', ['name' => 'F', 'color' => 'berry']);
        $short = Json::string(self::body($client), 'id');
        foreach ([["F\0air", 'POST', '/api/projects'], ["Fair\0", 'PATCH', "/api/projects/$short"], [" \0 ", 'POST', '/api/projects'], ["\0", 'PATCH', "/api/projects/$id"]] as [$name, $method, $url]) {
            $client->jsonRequest($method, $url, ['name' => $name, 'color' => 'berry']);
            self::assertResponseStatusCodeSame(422, (string) json_encode($name));
        }
        $client->jsonRequest('PATCH', "/api/projects/$id", ['name' => "Fe\0rn", 'color' => 'berry']);
        self::assertSame('Fern', Json::at(self::body($client), 'name'));
        $client->getCookieJar()->clear();

        self::assertSame($id, Json::string(self::call($client, $token, 'POST', '/api/v1/projects', ['name' => "F\0ern"]), 'id'));
        self::assertSame(['Fern', 'F'], array_column(self::call($client, $token, 'GET', '/api/v1/projects'), 'name'));

        $task = self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => "a\0b", 'notes' => "n\0\n\tm"]);
        $taskId = Json::string($task, 'id');
        self::assertSame(['ab', "n\n\tm"], [Json::at($task, 'title'), Json::at($task, 'notes')]);
        self::assertSame('ab', self::stored($taskId)['title']);
        self::call($client, $token, 'PUT', "/api/v1/tasks/$taskId", ['title' => "c\0d"]);
        self::assertSame('cd', self::stored($taskId)['title']);
        self::call($client, $token, 'PATCH', "/api/v1/tasks/$taskId", ['title' => "e\0f"]);
        self::assertSame('ef', self::stored($taskId)['title']);
    }

    public function testControlCharactersAreRefusedInExternalIdsAndRevisions(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $client->getCookieJar()->clear();
        $id = Json::string(self::call($client, $token, 'POST', '/api/v1/tasks', ['title' => 'A', 'externalId' => 'x']), 'id');

        $refused = [
            ['POST', '/api/v1/tasks', ['title' => 'B', 'externalId' => "x\0y"]],
            ['POST', '/api/v1/tasks', ['title' => 'B', 'externalId' => 'y', 'externalRevision' => "r\u{0001}"]],
            ['PATCH', "/api/v1/tasks/$id", ['title' => 'B', 'externalRevision' => "r\0"]],
            ['GET', '/api/v1/tasks?externalId=x%00y', null],
            ['GET', '/api/v1/tasks?externalId=%FF', null],
            ['GET', '/api/v1/tasks/changes?since=%FF', null],
        ];
        foreach ($refused as [$method, $url, $body]) {
            self::call($client, $token, $method, $url, $body);
            self::assertResponseStatusCodeSame(422, "$method $url ".json_encode($body));
        }
        $batch = self::call($client, $token, 'POST', '/api/v1/tasks/batch', ['operations' => [['op' => 'create', 'title' => 'B', 'externalId' => "x\0"]]]);
        self::assertSame(422, Json::at($batch, 'results', 0, 'status'));

        self::assertSame(['A'], array_column(self::call($client, $token, 'GET', '/api/v1/tasks'), 'title'));
        foreach (['en' => 'Invalid identifier.', 'fr' => 'Identifiant invalide.'] as $locale => $message) {
            $client->request('GET', '/api/v1/tasks?externalId=x%00', server: ['HTTP_AUTHORIZATION' => "Bearer $token", 'HTTP_ACCEPT' => 'application/json', 'HTTP_ACCEPT_LANGUAGE' => $locale]);
            self::assertStringContainsString($message, Json::string(self::body($client), 'detail'));
        }
    }

    public function testNotesHaveAMaximumEverywhere(): void
    {
        $client = self::signedInClient();
        $token = self::token($client);
        $notes = str_repeat('é', Task::MAX_NOTES_LENGTH);
        $client->jsonRequest('POST', '/api/tasks', ['title' => 'Log', 'notes' => $notes]);
        self::assertResponseStatusCodeSame(201);
        $id = Json::string(self::body($client), 'id');

        foreach ([['POST', '/api/tasks'], ['PATCH', "/api/tasks/$id"]] as [$method, $url]) {
            $client->jsonRequest($method, $url, ['title' => 'Log', 'notes' => $notes.'!']);
            self::assertResponseStatusCodeSame(422, "$method $url");
        }
        $client->getCookieJar()->clear();
        foreach ([['POST', '/api/v1/tasks'], ['PUT', "/api/v1/tasks/$id"], ['PATCH', "/api/v1/tasks/$id"]] as [$method, $url]) {
            self::call($client, $token, $method, $url, ['title' => 'Log', 'notes' => $notes.'!']);
            self::assertResponseStatusCodeSame(422, "$method $url");
        }
    }

    public function testATokenRemembersItsLastUseEveryFiveMinutes(): void
    {
        $client = self::createClient();
        $user = SecurityUser::fromUser(self::createUser());
        $client->loginUser($user);
        $token = self::token($client);
        $lastUse = static function () use ($client, $user): mixed {
            $client->loginUser($user);
            $client->jsonRequest('GET', '/api/tokens');
            $at = Json::at(self::body($client), '0', 'lastUsedAt');
            $client->getCookieJar()->clear();

            return $at;
        };
        self::assertNull($lastUse());

        foreach (['08:00' => '08:00', '08:04' => '08:00', '08:05' => '08:05'] as $called => $remembered) {
            self::freezeAt("2026-10-06 $called UTC");
            self::call($client, $token, 'GET', '/api/v1/projects');
            self::assertSame("2026-10-06T$remembered:00+00:00", $lastUse());
        }
    }

    /**
     * @return array<mixed>|null
     */
    private static function withoutId(mixed $task): ?array
    {
        return \is_array($task) ? array_diff_key($task, ['id' => true]) : null;
    }

    /**
     * @return array<string, mixed>
     */
    private static function stored(string $id): array
    {
        $entities = self::getContainer()->get(EntityManagerInterface::class);
        $entities->clear();
        $task = $entities->find(Task::class, Ulid::fromString($id));
        self::assertNotNull($task);

        return [
            'title' => $task->title(),
            'notes' => $task->notes(),
            'project' => (string) $task->project()?->id(),
            'parent' => (string) $task->parent()?->id(),
            'plannedOn' => Day::format($task->plannedOn()),
            'dueOn' => Day::format($task->dueOn()),
            'quadrant' => $task->quadrant(),
            'repeats' => null !== $task->recurrence(),
        ];
    }

    private static function holdBatchSlot(Connection $connection, User $user): bool
    {
        return (bool) $connection->fetchOne('SELECT pg_try_advisory_lock(?, hashtext(?))', [DoctrineBatchSlot::NAMESPACE, (string) $user->id()]);
    }

    /**
     * @return array<mixed>
     */
    private static function withoutTrace(string $content): array
    {
        return array_diff_key(Json::decode($content), ['trace' => true]);
    }

    /**
     * @return array<mixed>
     */
    private static function issue(KernelBrowser $client, string $name): array
    {
        $client->jsonRequest('POST', '/api/tokens', ['name' => $name]);
        self::assertResponseStatusCodeSame(201);

        return self::body($client);
    }

    private static function token(KernelBrowser $client, string $name = 'MossyTrunk'): string
    {
        return Json::string(self::issue($client, $name), 'token');
    }

    /**
     * @param array<string, mixed>|null $body
     *
     * @return array<mixed>
     */
    private static function call(KernelBrowser $client, ?string $token, string $method, string $url, ?array $body = null): array
    {
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        if (null !== $token) {
            $server['HTTP_AUTHORIZATION'] = "Bearer $token";
        }
        $client->request($method, $url, server: $server, content: null === $body ? null : (string) json_encode($body));
        $content = (string) $client->getResponse()->getContent();

        return json_validate($content) && $client->getResponse()->isSuccessful() ? self::body($client) : [];
    }

    /**
     * @return array<mixed>
     */
    private static function body(KernelBrowser $client): array
    {
        return Json::decode((string) $client->getResponse()->getContent());
    }
}
