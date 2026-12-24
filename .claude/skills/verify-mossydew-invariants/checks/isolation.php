<?php

declare(strict_types=1);

require __DIR__.'/bootstrap.php';

use App\Application\Identity\CreateAccessToken\CreateAccessTokenHandler;
use App\Application\Identity\CreateApiToken\CreateApiTokenHandler;
use App\Application\Identity\IssueDeviceToken\IssueDeviceTokenHandler;
use App\Domain\Gamification\Greenhouse\Greenhouse;
use App\Domain\Gamification\Herbarium\SpeciesCatalog;
use App\Domain\Gamification\Herbarium\Specimen;
use App\Domain\Gamification\Player;
use App\Domain\Identity\User;
use App\Domain\Mystery\CaseGenerator;
use App\Domain\Mystery\Investigation;
use App\Domain\Planning\Injust\InjustLink;
use App\Domain\Planning\Project;
use App\Domain\Planning\ProjectColor;
use App\Domain\Planning\Quadrant;
use App\Domain\Planning\Task;
use App\Domain\Social\FriendInvite;
use App\Domain\Social\Friendship;
use App\Domain\Social\SharedGoal;
use App\Infrastructure\Security\SecurityUser;
use Symfony\Component\Uid\Ulid;

const SECRET = 'SECRET';

$kernel = kernel();
$services = services($kernel);
$em = em($services);
$database = $em->getConnection()->getNativeConnection();
$now = new DateTimeImmutable();
$case = $services->get(CaseGenerator::class)->generate(6);
$murderer = $case->floorplan->murdererIn($case->solution, $case->victim);

$newUser = static function (string $name) use ($em, $now): User {
    $id = strtolower((string) new Ulid());
    $user = User::join($id, $id.'@mossydew.test', $name, 'Europe/Paris', $now);
    array_map($em->persist(...), [$user, Player::start($user), Greenhouse::open($user)]);

    return $user;
};

$newPerson = static function (string $name) use ($em, $services, $now, $newUser, $case): array {
    $user = $newUser($name);
    $friend = $newUser($name.' friend');
    $project = Project::create($user, $name.' project', ProjectColor::Moss, $now, 0);
    $task = Task::create($user, $name.' task', $now);
    $task->classify(Quadrant::DoFirst, 0);
    $task->planFor($now);
    $task->describe($name.' notes');
    $filed = Task::create($user, $name.' filed', $now);
    $filed->fileUnder($project);
    $done = Task::create($user, $name.' done', $now);
    $done->complete($now);
    $goal = SharedGoal::set($user, $name.' goal', 5, $now->modify('+9 days'), [$friend], $now);
    $open = Investigation::open($user, $case, $now);
    $linked = Task::create($user, $name.' linked', $now);
    $linked->linkTo('injust:step:'.$name, 'aaaa');
    array_map($em->persist(...), [
        $project, $task, $filed, $done, $linked, $goal, $open, InjustLink::open($user), Friendship::between($user, $friend, $now),
        Specimen::collect($user, SpeciesCatalog::all()[SECRET === $name ? 0 : 1], $now), FriendInvite::send($user, bin2hex(random_bytes(24)), $now),
    ]);
    $em->flush();
    actAs($services, (string) $user->id());
    $api = $services->get(CreateApiTokenHandler::class)($name.' app');

    return [
        'user' => $user,
        'device' => $services->get(IssueDeviceTokenHandler::class)(),
        'token' => $services->get(CreateAccessTokenHandler::class)(),
        'apiSecret' => $api->token, 'apiToken' => $api->apiToken->id,
        'friend' => (string) $friend->id(), 'project' => (string) $project->id(), 'task' => (string) $task->id(), 'filed' => (string) $filed->id(),
        'done' => (string) $done->id(), 'goal' => (string) $goal->id(), 'case' => (string) $open->id(), 'species' => SpeciesCatalog::all()[SECRET === $name ? 0 : 1]->slug,
    ];
};

$tables = $database->query("SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'id' GROUP BY 1")->fetchAll(PDO::FETCH_COLUMN);

$rowsOfOthers = static function (array $intruder) use ($database, $tables): array {
    $mine = [$intruder['user']->id()->toRfc4122(), $database->query("SELECT id FROM greenhouse WHERE owner_id = '".$intruder['user']->id()->toRfc4122()."'")->fetchColumn()];
    $rows = [];
    foreach ($tables as $table) {
        foreach ($database->query("SELECT row_to_json(t)::text FROM \"$table\" t ORDER BY id")->fetchAll(PDO::FETCH_COLUMN) as $row) {
            if (array_all($mine, static fn (string $id): bool => !str_contains($row, $id))) {
                $rows[] = "$table $row";
            }
        }
    }

    return $rows;
};

$id = static fn (string $kind, array $body = []): Closure => static fn (array $theirs): array => [['id' => $theirs[$kind]], $body];

$targeted = [
    'api_tasks_show' => [$id('task')],
    'api_tasks_edit' => [$id('task', ['title' => 'Mine']), static fn (array $theirs, array $own): array => [['id' => $own['task']], ['title' => 'Mine', 'projectId' => $theirs['project']]]],
    'api_tasks_delete' => [$id('task')],
    'api_tasks_create' => [static fn (array $theirs): array => [[], ['title' => 'Mine', 'projectId' => $theirs['project']]]],
    'api_tasks_classify' => [$id('task', ['quadrant' => 'eliminate'])],
    'api_tasks_complete' => [$id('task')],
    'api_tasks_estimate' => [$id('task', ['minutes' => 60])],
    'api_tasks_plan' => [$id('task', ['when' => 'tomorrow'])],
    'api_tasks_reopen' => [$id('done')],
    'api_tasks_add_subtask' => [$id('task', ['title' => 'Mine'])],
    'api_tasks_subtasks' => [$id('task')],
    'api_tasks_parent' => [
        static fn (array $theirs, array $own): array => [['id' => $theirs['task']], ['parentId' => $own['filed']]],
        static fn (array $theirs, array $own): array => [['id' => $own['task']], ['parentId' => $theirs['filed']]],
    ],
    'api_matrix_order' => [static fn (array $theirs): array => [['quadrant' => 'do_first'], ['ids' => [$theirs['task']]]]],
    'api_projects_order' => [static fn (array $theirs): array => [[], ['ids' => [$theirs['project']]]]],
    'api_projects_edit' => [$id('project', ['name' => 'Mine', 'color' => 'fjord'])],
    'api_projects_delete' => [$id('project')],
    'api_project_tasks' => [$id('project')],
    'api_friends_remove' => [$id('friend')],
    'api_goals_set' => [static fn (array $theirs): array => [[], ['title' => 'Mine', 'target' => 3, 'endsOn' => '2099-01-01', 'friendIds' => [$theirs['friend']]]]],
    'api_goals_leave' => [$id('goal')],
    'api_mystery_notes' => [$id('case', ['placements' => [0, null, null, null, null, null], 'crosses' => []])],
    'api_mystery_accusation' => [$id('case', ['placements' => $case->solution, 'murderer' => $murderer])],
    'api_greenhouse_plant' => [static fn (array $theirs): array => [['pot' => 1], ['species' => $theirs['species']]]],
    'widget_tasks_complete' => [$id('task')],
    'widget_tasks_reopen' => [$id('done')],
    'api_tokens_revoke' => [$id('apiToken')],
    'api_v1_tasks_show' => [$id('task')],
    'api_v1_tasks_edit' => [$id('task', ['title' => 'Mine']), static fn (array $theirs, array $own): array => [['id' => $own['task']], ['title' => 'Mine', 'projectId' => $theirs['project']]]],
    'api_v1_tasks_patch' => [$id('task', ['title' => 'Mine']), static fn (array $theirs, array $own): array => [['id' => $own['task']], ['title' => 'Mine', 'projectId' => $theirs['project']]]],
    'api_v1_tasks_delete' => [$id('task')],
    'api_v1_tasks_create' => [static fn (array $theirs): array => [[], ['title' => 'Mine', 'projectId' => $theirs['project']]]],
    'api_v1_tasks_complete' => [$id('task')],
    'api_v1_tasks_reopen' => [$id('done')],
];

$feed = [
    'format' => 'injust-releases/task-feed', 'version' => 1, 'instance' => 'formal', 'seq' => 1, 'state' => 'on', 'journal' => ['epoch' => null, 'appliedThrough' => 99],
    'open' => [], 'closed' => [['id' => 'step:'.SECRET, 'status' => 'done']],
];

$plain = [
    'api_achievements' => [], 'api_achievements_seen' => [], 'api_friends_list' => [], 'api_friends_invites_create' => [], 'api_greenhouse' => [],
    'api_greenhouse_expedition' => [], 'api_greenhouse_upgrade' => [], 'api_greenhouse_unplant' => [], 'api_herbarium' => [],
    'api_imports_super_productivity' => ['task' => ['ids' => [], 'entities' => []]], 'api_integrations_injust' => [], 'api_integrations_injust_token_create' => [],
    'api_integrations_injust_token_revoke' => [], 'api_matrix' => [], 'api_me_adhd_mode' => ['enabled' => true], 'api_me_design' => ['design' => 'cozy'],
    'api_me_icons' => ['icons' => 'phosphor'], 'api_me_language' => ['language' => 'fr'], 'api_me_low_energy' => ['on' => true], 'api_me_mysteries' => ['enabled' => true],
    'api_me_theme' => ['background' => '#000000', 'accent' => '#ffffff'], 'api_me_timezone' => ['timezone' => 'UTC'], 'api_mystery' => [], 'api_mystery_open' => [],
    'api_player' => [], 'api_projects_create' => ['name' => 'New'], 'api_projects_list' => [], 'api_stats' => [], 'api_tasks_brain_dump' => ['text' => 'New'],
    'api_tasks_done' => [], 'api_tasks_earlier_spread' => [], 'api_tasks_inbox' => [], 'api_tasks_overdue_today' => [], 'api_tasks_today' => [],
    'api_tasks_today_wrap_up' => [], 'api_tasks_upcoming' => [], 'api_widget_token_issue' => [], 'integrations_injust_feed' => $feed,
    'integrations_injust_journal' => [], 'widget_today' => [], 'widget_token_revoke' => [],
    'api_v1_tasks_batch' => ['operations' => [['op' => 'create', 'title' => 'New']]], 'api_tokens_create' => ['name' => 'New'], 'api_tokens_list' => [], 'api_v1_projects_create' => ['name' => 'New'], 'api_v1_projects_list' => [], 'api_v1_tasks_changes' => [], 'api_v1_tasks_list' => [],
];

$notOwnerScoped = [
    'api_friends_invites_show' => 'an invite link is meant for another user', 'api_friends_invites_accept' => 'an invite link is meant for another user',
    'e2e_sign_in' => 'exists only in the test environment', 'login' => 'public', 'login_check' => 'public', 'logout' => 'acts on the session only', 'app' => 'probed below through the pages it preloads',
];

$ask = static function (array $person, string $method, string $url, ?array $body, array $headers = []) use ($kernel, $em): Symfony\Component\HttpFoundation\Response {
    $em->clear();
    $client = $kernel->getContainer()->get('test.client');
    $client->disableReboot();
    $client->getCookieJar()->clear();
    $bearer = match (true) {
        str_starts_with($url, '/widget') => $person['device'],
        str_starts_with($url, '/integrations') => $person['token'],
        str_starts_with($url, '/api/v1') => $person['apiSecret'],
        default => null,
    };
    if (null === $bearer) {
        $client->loginUser(SecurityUser::fromUser($person['user']));
    } else {
        $headers['HTTP_AUTHORIZATION'] = 'Bearer '.$bearer;
    }
    $client->request($method, $url, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', ...$headers], content: null === $body ? null : json_encode($body ?: new stdClass()));

    return $client->getResponse();
};

$failures = 0;
$probes = 0;
$fail = static function (string $what) use (&$failures): void {
    ++$failures;
    echo "FAIL  $what\n";
};

$attack = static function (string $what, string $method, string $url, ?array $body, array $intruder, array $headers = []) use ($ask, $rowsOfOthers, $fail, &$probes): int {
    ++$probes;
    $before = $rowsOfOthers($intruder);
    $response = $ask($intruder, $method, $url, $body, $headers);
    $changed = array_merge(array_diff($before, $after = $rowsOfOthers($intruder)), array_diff($after, $before));
    if ([] !== $changed) {
        $fail("$what: another user's rows changed, e.g. ".mb_strimwidth($changed[0], 0, 160, '…'));
    }
    if (str_contains((string) $response->getContent(), SECRET)) {
        $fail("$what: the answer shows another user's data");
    }

    return $response->getStatusCode();
};

$fill = static function (string $path, array $params): string {
    $params += ['facility' => 'misters', 'pot' => '1', 'quadrant' => 'do_first'];

    return preg_replace_callback('/\{(\w+)\}/', static fn (array $match): string => (string) $params[$match[1]], $path);
};

$router = $services->get('router');
$seen = [];
foreach ($router->getRouteCollection() as $name => $route) {
    if (str_starts_with($name, '_') || isset($notOwnerScoped[$name]) || str_starts_with($route->getPath(), '/_')) {
        continue;
    }
    $method = $route->getMethods()[0] ?? 'GET';
    $seen[$name] = true;
    if (isset($targeted[$name])) {
        foreach ($targeted[$name] as $number => $make) {
            $what = "$name".(0 === $number ? '' : ' (2)');
            $owner = $newPerson(SECRET);
            [$params, $body] = $make($owner, $owner);
            $status = $ask($owner, $method, $fill($route->getPath(), $params), 'GET' === $method ? null : $body)->getStatusCode();
            if ($status >= 300) {
                $fail("$what: the owner's own request answers $status, so the probe proves nothing; fix its ids or body in this file");
            }
            $owner = $newPerson(SECRET);
            $intruder = $newPerson('Mine');
            [$params, $body] = $make($owner, $intruder);
            $status = $attack($what, $method, $fill($route->getPath(), $params), 'GET' === $method ? null : $body, $intruder);
            if ('api_greenhouse_plant' === $name ? $status < 400 : 404 !== $status) {
                $fail("$what: another user's request answers $status instead of 404");
            }
        }
    } elseif (isset($plain[$name])) {
        $newPerson(SECRET);
        $status = $attack($name, $method, $fill($route->getPath(), []), 'GET' === $method ? null : $plain[$name], $newPerson('Mine'));
        if ($status >= 500) {
            $fail("$name: answers $status");
        }
    } else {
        $fail("$name ($method {$route->getPath()}): new route, add it to \$targeted when it takes an id, else to \$plain");
    }
}

foreach (['/projects/%project%', '/focus/%task%'] as $page) {
    $owner = $newPerson(SECRET);
    $attack("page $page", 'GET', str_replace(['%project%', '%task%'], [$owner['project'], $owner['task']], $page), null, $newPerson('Mine'));
}
$owner = $newPerson(SECRET);
$intruder = $newPerson('Mine');
$attack('X-Refresh', 'POST', '/api/tasks/'.$intruder['task'].'/plan', ['when' => 'today'], $intruder, ['HTTP_X_REFRESH' => json_encode(['/api/projects/'.$owner['project'].'/tasks', '/api/tasks/'.$owner['task'], '/api/matrix'])]);

$owner = $newPerson(SECRET);
$attack('tasks of their project', 'GET', '/api/v1/tasks?project='.$owner['project'], null, $newPerson('Mine'));
$owner = $newPerson(SECRET);
$intruder = $newPerson('Mine');
$batch = ['operations' => [
    ['op' => 'edit', 'id' => $owner['task'], 'title' => 'Mine'],
    ['op' => 'complete', 'id' => $owner['task']],
    ['op' => 'reopen', 'id' => $owner['done']],
    ['op' => 'delete', 'id' => $owner['task']],
    ['op' => 'create', 'title' => 'Mine', 'projectId' => $owner['project']],
    ['op' => 'edit', 'id' => $intruder['task'], 'title' => 'Mine', 'projectId' => $owner['project']],
]];
$attack('batch on their tasks', 'POST', '/api/v1/tasks/batch', $batch, $intruder);
$results = json_decode((string) $ask($intruder, 'POST', '/api/v1/tasks/batch', $batch)->getContent(), true)['results'] ?? [];
if (array_fill(0, count($batch['operations']), 404) !== array_column($results, 'status')) {
    $fail('batch on their tasks: an operation does not answer 404');
}
$owner = $newPerson(SECRET);
$em->clear();
$em->remove($em->find(Task::class, Ulid::fromString($owner['task'])));
$em->flush();
++$probes;
if (str_contains((string) $ask($newPerson('Mine'), 'GET', '/api/v1/tasks/changes?since=2000-01-01T00:00:00Z', null)->getContent(), $owner['task'])) {
    $fail("deleted tasks: the answer shows another user's data");
}

foreach (array_diff_key($targeted + $plain, $seen) as $name => $_) {
    $fail("$name: this route is gone, take it off the list");
}
printf("%s %d requests on another user's data\n", 0 === $failures ? 'ok   ' : 'FAIL ', $probes);
exit(0 === $failures ? 0 : 1);
