<?php

declare(strict_types=1);

namespace App\Tests\Functional\Api;

use App\Infrastructure\Security\SecurityUser;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class PublicApiTest extends WebTestCase
{
    use FreezesClock;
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

    public function testEachTokenKindOpensOnlyItsOwnRoutes(): void
    {
        $client = self::signedInClient();
        $api = self::token($client);
        $client->jsonRequest('POST', '/api/integrations/injust/token');
        $injust = Json::string(self::body($client), 'token');
        $client->jsonRequest('POST', '/api/widget/token');
        $device = Json::string(self::body($client), 'token');
        $client->getCookieJar()->clear();

        foreach ([null, 'mdp_unknown', $injust, $device] as $token) {
            self::call($client, $token, 'GET', '/api/v1/projects');
            self::assertResponseStatusCodeSame(401);
        }
        foreach (['/widget/today', '/integrations/injust/journal', '/api/tasks/inbox', '/api/tokens'] as $url) {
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
        foreach ([['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/complete'], ['POST', '/reopen']] as [$method, $action]) {
            self::call($client, $stranger, $method, "/api/v1/tasks/$id$action", 'PUT' === $method ? ['title' => 'Mine'] : null);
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
        $client->jsonRequest('DELETE', "/api/tasks/{$ids['gone']}");
        $client->jsonRequest('DELETE', "/api/projects/$project");
        $client->getCookieJar()->clear();

        $changes = self::call($client, $token, 'GET', '/api/v1/tasks/changes?since='.rawurlencode('2026-10-06T11:00:00+02:00'));
        self::assertEqualsCanonicalizing([$ids['done'], $ids['filed']], array_column(Json::array($changes, 'changed'), 'id'));
        self::assertEqualsCanonicalizing([$ids['gone'], $step], array_column(Json::array($changes, 'deleted'), 'id'));

        self::call($client, $token, 'GET', '/api/v1/tasks/changes?since=yesterday');
        self::assertResponseStatusCodeSame(422);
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
