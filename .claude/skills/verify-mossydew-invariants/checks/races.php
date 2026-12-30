<?php

declare(strict_types=1);

require __DIR__.'/bootstrap.php';
require __DIR__.'/lanes.php';

use App\Gamification\Domain\Achievement\AchievementReferee;
use App\Gamification\Domain\Achievement\AchievementRule;
use App\Gamification\Domain\Greenhouse\DewGain;
use App\Gamification\Domain\Greenhouse\Greenhouse;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\Specimen;
use App\Gamification\Domain\Player;
use App\Gamification\Domain\Reward;
use App\Identity\Domain\User;
use App\Mystery\Domain\CaseGenerator;
use App\Mystery\Domain\Investigation;
use App\Planning\Domain\Project;
use App\Planning\Domain\ProjectColor;
use App\Planning\Domain\Quadrant;
use App\Planning\Domain\Recurrence;
use App\Planning\Domain\RecurrenceUnit;
use App\Planning\Domain\Task;
use App\Shared\Domain\Day;
use App\Social\Domain\FriendInvite;
use App\Social\Domain\Friendship;
use App\Social\Domain\SharedGoal;
use Symfony\Component\Uid\Ulid;

$services = services(kernel());
$em = em($services);
$database = $em->getConnection()->getNativeConnection();
$now = new DateTimeImmutable();

$save = static function (object ...$entities) use ($em): void {
    array_map($em->persist(...), $entities);
    $em->flush();
};

$case = $services->get(CaseGenerator::class)->generate(6);
$achievements = implode(',', array_map(static fn (AchievementRule $rule): string => $rule->id(), $services->get(AchievementReferee::class)->rules()));

$newUser = static function (int $xp = 0, int $dew = 0, int $species = 0, bool $newcomer = false) use ($save, $now, $database, $achievements): User {
    $id = strtolower((string) new Ulid());
    $user = User::join($id, $id.'@mossydew.test', 'Louis', 'Europe/Paris', $now);
    $player = Player::start($user);
    $player->earn(new Reward($xp));
    $greenhouse = Greenhouse::open($user);
    $greenhouse->receive(new DewGain($dew));
    $save($user, $player, $greenhouse, ...array_map(static fn ($one) => Specimen::collect($user, $one, $now), array_slice(SpeciesCatalog::all(), 0, $species)));
    if (!$newcomer) {
        $database->prepare("INSERT INTO unlocked_achievement (id, owner_id, achievement, unlocked_at) SELECT gen_random_uuid(), ?, unnest(string_to_array(?, ',')), now()")->execute([$user->id()->toRfc4122(), $achievements]);
    }

    return $user;
};

$newTask = static function (User $user, string $title, Quadrant $quadrant = Quadrant::DoFirst) use ($now): Task {
    $task = Task::create($user, $title, $now);
    $task->classify($quadrant, 0);

    return $task;
};

$newProject = static function (User $user, string $name) use ($save, $now): Project {
    $save($project = Project::create($user, $name, ProjectColor::Moss, $now, 0));

    return $project;
};

$newGoal = static function (int $target, User $one, User $two) use ($save, $now): SharedGoal {
    $goal = SharedGoal::set($one, 'Together', $target, $now->modify('+9 days'), [$two], $now);
    $save($goal);

    return $goal;
};

$by = static fn (User $user, string $op, mixed ...$args): array => ['op' => $op, 'user' => (string) $user->id(), 'args' => $args];

$complete = static function (User $user, Task $task) use ($services): void {
    actAs($services, (string) $user->id());
    $services->get(App\Progress\Application\CompleteTask\CompleteTaskHandler::class)($task->id());
};

$look = static function (User ...$users) use ($em): Closure {
    $ids = array_map(static fn (User $user): string => $user->id()->toRfc4122(), $users);

    return static function () use ($em, $ids): array {
        $ask = static fn (string $sql): array => array_merge(...array_map(static fn (string $id): array => $em->getConnection()->fetchAllAssociative($sql, ['u' => $id]), $ids));

        return [
            'tasks done' => $ask("SELECT title, completed_at IS NOT NULL AS done FROM task WHERE owner_id = :u AND recurrence_unit IS NULL ORDER BY title"),
            'XP' => $ask('SELECT xp, highest_level FROM player WHERE owner_id = :u'),
            'dew' => $ask('SELECT dew, dew_gathered FROM greenhouse WHERE owner_id = :u'),
            'greenhouse' => $ask('SELECT expeditions, facilities_misters, facilities_glasshouse, (SELECT count(species) FROM greenhouse_pot WHERE greenhouse_id = g.id) AS planted FROM greenhouse g WHERE owner_id = :u'),
            'mosses' => $ask('SELECT count(*) FROM specimen WHERE owner_id = :u'),
            'shared goal' => $ask('SELECT contributed, departed, reached_at IS NOT NULL AS reached FROM goal_member m JOIN shared_goal g ON g.id = m.goal_id WHERE user_id = :u'),
            'abandoned goals' => $ask('SELECT count(*) FROM shared_goal g WHERE NOT EXISTS (SELECT 1 FROM goal_member m WHERE m.goal_id = g.id) AND :u::text IS NOT NULL'),
            'next occurrences' => $ask('SELECT count(*) FROM task WHERE owner_id = :u AND recurrence_unit IS NOT NULL'),
            'case' => $ask('SELECT solved_at IS NOT NULL AS solved, notes FROM investigation WHERE owner_id = :u'),
            'task details' => $ask('SELECT t.title, t.notes, p.title AS parent, lower(project.name) AS project, t.recurrence_unit, t.planned_on, t.due_on, t.quadrant, t.rank FROM task t LEFT JOIN task p ON p.id = t.parent_id LEFT JOIN project ON project.id = t.project_id WHERE t.owner_id = :u ORDER BY t.title, t.completed_at IS NULL'),
            'projects' => $ask('SELECT lower(name) AS name FROM project WHERE owner_id = :u ORDER BY name'),
            'tokens' => $ask('SELECT lower(name) AS name FROM api_token WHERE owner_id = :u ORDER BY name'),
            'friends' => $ask('SELECT count(*) FROM friendship WHERE first_id = :u OR second_id = :u'),
            'invites used' => $ask('SELECT count(*) FROM friend_invite WHERE inviter_id = :u AND accepted_by_id IS NOT NULL'),
        ];
    };
};

$scenarios = [
    'the same task completed twice' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $save($task = $newTask($user = $newUser(), 'Water'));

            return [$by($user, 'complete', (string) $task->id()), $by($user, 'complete', (string) $task->id()), $look($user)];
        },
    ],
    'the first two tasks of a newcomer completed at once' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser(newcomer: true);
            $save($one = $newTask($user, 'One'), $two = $newTask($user, 'Two'));

            return [$by($user, 'complete', (string) $one->id()), $by($user, 'complete', (string) $two->id()), $look($user)];
        },
    ],
    'two tasks completed at once, each enough for the next level, one moss left to find' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser(xp: 145, species: count(SpeciesCatalog::all()) - 1);
            $save($one = $newTask($user, 'One'), $two = $newTask($user, 'Two'));

            return [$by($user, 'complete', (string) $one->id()), $by($user, 'complete', (string) $two->id()), $look($user)];
        },
    ],
    'the last two subtasks completed at once' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $now): array {
            $parent = $newTask($user = $newUser(), 'Parent');
            $one = $parent->addSubtask('One', $now);
            $two = $parent->addSubtask('Two', $now);
            $save($parent);

            return [$by($user, 'complete', (string) $one->id()), $by($user, 'complete', (string) $two->id()), $look($user)];
        },
    ],
    'the same task reopened twice' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $complete): array {
            $save($task = $newTask($user = $newUser(xp: 60, dew: 40), 'Water'));
            $complete($user, $task);

            return [$by($user, 'reopen', (string) $task->id()), $by($user, 'reopen', (string) $task->id()), $look($user)];
        },
    ],
    'one task reopened while another is completed, with a shared goal' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $complete, $newGoal): array {
            $user = $newUser(xp: 30, dew: 40);
            $newGoal(9, $user, $friend = $newUser());
            $save($done = $newTask($user, 'Done'), $open = $newTask($user, 'Open'));
            $complete($user, $done);

            return [$by($user, 'reopen', (string) $done->id()), $by($user, 'complete', (string) $open->id()), $look($user, $friend)];
        },
    ],
    'two friends complete the last task of a shared goal at once' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $newGoal): array {
            $newGoal(1, $user = $newUser(), $friend = $newUser());
            $save($mine = $newTask($user, 'Mine'), $theirs = $newTask($friend, 'Theirs'));

            return [$by($user, 'complete', (string) $mine->id()), $by($friend, 'complete', (string) $theirs->id()), $look($user, $friend)];
        },
    ],
    'the last two members leave a shared goal at once' => [
        'set' => static function () use ($newUser, $by, $look, $newGoal): array {
            $goal = $newGoal(5, $user = $newUser(), $friend = $newUser());

            return [$by($user, 'leave', (string) $goal->id()), $by($friend, 'leave', (string) $goal->id()), $look($user, $friend)];
        },
    ],
    'a shared goal left twice' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $complete, $newGoal): array {
            $goal = $newGoal(5, $user = $newUser(), $friend = $newUser());
            $save($done = $newTask($user, 'Done'));
            $complete($user, $done);

            return [$by($user, 'leave', (string) $goal->id()), $by($user, 'leave', (string) $goal->id()), $look($user, $friend)];
        },
    ],
    'a shared goal left while the leaver completes a task' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $newGoal): array {
            $goal = $newGoal(1, $user = $newUser(), $friend = $newUser());
            $save($open = $newTask($user, 'Open'));

            return [$by($user, 'leave', (string) $goal->id()), $by($user, 'complete', (string) $open->id()), $look($user, $friend)];
        },
    ],
    'a shared goal left while the leaver reopens a task' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $complete, $newGoal): array {
            $goal = $newGoal(5, $user = $newUser(xp: 30, dew: 40), $friend = $newUser());
            $save($done = $newTask($user, 'Done'));
            $complete($user, $done);

            return [$by($user, 'leave', (string) $goal->id()), $by($user, 'reopen', (string) $done->id()), $look($user, $friend)];
        },
    ],
    'a shared goal left while a friend completes its last task' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $complete, $newGoal): array {
            $goal = $newGoal(2, $user = $newUser(), $friend = $newUser());
            $save($done = $newTask($user, 'Done'), $theirs = $newTask($friend, 'Theirs'));
            $complete($user, $done);

            return [$by($user, 'leave', (string) $goal->id()), $by($friend, 'complete', (string) $theirs->id()), $look($user, $friend)];
        },
    ],
    'a repeating task completed twice' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $task = $newTask($user = $newUser(), 'Water');
            $task->repeat(new Recurrence(1, RecurrenceUnit::Week));
            $save($task);

            return [$by($user, 'complete', (string) $task->id()), $by($user, 'complete', (string) $task->id()), $look($user)];
        },
    ],
    'a task deleted while it is completed' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $save($task = $newTask($user = $newUser(), 'Water'));

            return [$by($user, 'complete', (string) $task->id()), $by($user, 'delete', (string) $task->id()), $look($user)];
        },
    ],
    'two projects created at once, their names differing only by case' => [
        'set' => static function () use ($newUser, $by, $look): array {
            $user = $newUser();

            return [$by($user, 'project', 'Home'), $by($user, 'project', 'home'), $look($user)];
        },
    ],
    'two tokens created at once, their names differing only by case' => [
        'set' => static function () use ($newUser, $by, $look): array {
            $user = $newUser();

            return [$by($user, 'token', 'Script'), $by($user, 'token', 'script'), $look($user)];
        },
    ],
    'a facility level confirmed twice with the dew for two' => [
        'set' => static function () use ($newUser, $by, $look): array {
            $user = $newUser(dew: 300);

            return [$by($user, 'upgrade', 'misters', 1), $by($user, 'upgrade', 'misters', 1), $look($user)];
        },
    ],
    'an expedition while a task is completed' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $save($task = $newTask($user = $newUser(dew: 160), 'Water'));

            return [$by($user, 'expedition'), $by($user, 'complete', (string) $task->id()), $look($user)];
        },
    ],
    'an expedition while a task is completed for a new level, one moss left to find' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $save($task = $newTask($user = $newUser(xp: 145, dew: 400, species: count(SpeciesCatalog::all()) - 1), 'Water'));

            return [$by($user, 'expedition'), $by($user, 'complete', (string) $task->id()), $look($user)];
        },
    ],
    'a friend on an expedition while a shared goal is reached, one moss left to find' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $newGoal): array {
            $newGoal(1, $user = $newUser(), $friend = $newUser(dew: 400, species: count(SpeciesCatalog::all()) - 1));
            $save($task = $newTask($user, 'Mine'));

            return [$by($user, 'complete', (string) $task->id()), $by($friend, 'expedition'), $look($user, $friend)];
        },
    ],
    'a friend completes a task for a new level while a shared goal is reached, one moss left to find' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look, $newGoal): array {
            $newGoal(1, $user = $newUser(), $friend = $newUser(xp: 145, species: count(SpeciesCatalog::all()) - 1));
            $save($mine = $newTask($user, 'Mine'), $theirs = $newTask($friend, 'Theirs'));

            return [$by($user, 'complete', (string) $mine->id()), $by($friend, 'complete', (string) $theirs->id()), $look($user, $friend)];
        },
    ],
    'two expeditions with the dew for one' => [
        'set' => static function () use ($newUser, $by, $look): array {
            $user = $newUser(dew: 160);

            return [$by($user, 'expedition'), $by($user, 'expedition'), $look($user)];
        },
    ],
    'the same moss planted in two pots' => [
        'set' => static function () use ($newUser, $by, $look): array {
            $user = $newUser(species: 1);
            $slug = SpeciesCatalog::all()[0]->slug;

            return [$by($user, 'plant', 1, $slug), $by($user, 'plant', 2, $slug), $look($user)];
        },
    ],
    'case notes saved while the case is solved' => [
        'set' => static function () use ($newUser, $save, $by, $look, $case, $now): array {
            $save($open = Investigation::open($user = $newUser(), $case, $now));
            $id = (string) $open->id();

            return [$by($user, 'accuse', $id, $case->solution, $open->murderer()), $by($user, 'notes', $id, [0, null, null, null, null, null]), $look($user)];
        },
    ],
    'two people accept the same invite' => [
        'set' => static function () use ($newUser, $save, $by, $look, $now): array {
            $secret = bin2hex(random_bytes(24));
            $save(FriendInvite::send($inviter = $newUser(), $secret, $now));

            return [$by($one = $newUser(), 'accept', $secret), $by($two = $newUser(), 'accept', $secret), $look($inviter, $one, $two)];
        },
    ],
    'one person accepts the same invite twice' => [
        'set' => static function () use ($newUser, $save, $by, $look, $now): array {
            $secret = bin2hex(random_bytes(24));
            $save(FriendInvite::send($inviter = $newUser(), $secret, $now));
            $user = $newUser();

            return [$by($user, 'accept', $secret), $by($user, 'accept', $secret), $look($inviter, $user)];
        },
    ],
    'two people accept each other\'s invite' => [
        'set' => static function () use ($newUser, $save, $by, $look, $now): array {
            [$hers, $his] = [bin2hex(random_bytes(24)), bin2hex(random_bytes(24))];
            $save(FriendInvite::send($one = $newUser(), $hers, $now), FriendInvite::send($two = $newUser(), $his, $now));

            return [$by($two, 'accept', $hers), $by($one, 'accept', $his), $look($one, $two)];
        },
    ],
    'one person accepts two invites from the same friend' => [
        'set' => static function () use ($newUser, $save, $by, $look, $now): array {
            [$first, $second] = [bin2hex(random_bytes(24)), bin2hex(random_bytes(24))];
            $inviter = $newUser();
            $save(FriendInvite::send($inviter, $first, $now), FriendInvite::send($inviter, $second, $now));
            $user = $newUser();

            return [$by($user, 'accept', $first), $by($user, 'accept', $second), $look($inviter, $user)];
        },
    ],
    'a task moved under another while a subtask is added to it' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'nest', (string) $x->id(), (string) $y->id()), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a task moved under another while a third is moved under it' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'), $z = $newTask($user, 'Z'));

            return [$by($user, 'nest', (string) $x->id(), (string) $y->id()), $by($user, 'nest', (string) $z->id(), (string) $x->id()), $look($user)];
        },
    ],
    'a task moved under another while that one is moved under a third' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'), $w = $newTask($user, 'W'));

            return [$by($user, 'nest', (string) $x->id(), (string) $y->id()), $by($user, 'nest', (string) $y->id(), (string) $w->id()), $look($user)];
        },
    ],
    'two tasks moved under each other' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'nest', (string) $x->id(), (string) $y->id()), $by($user, 'nest', (string) $y->id(), (string) $x->id()), $look($user)];
        },
    ],
    'a task moved under another while an import brings it a subtask' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $x = $newTask($user, 'X');
            $x->linkTo('sp:x');
            $save($x, $y = $newTask($user, 'Y'));
            $backup = ['task' => ['entities' => ['step' => ['title' => 'Step', 'parentId' => 'x']]]];

            return [$by($user, 'nest', (string) $x->id(), (string) $y->id()), $by($user, 'import', $backup), $look($user)];
        },
    ],
    'two subtasks added to the same task at once' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $save($x = $newTask($user = $newUser(), 'X'));

            return [$by($user, 'subtask', (string) $x->id(), 'One'), $by($user, 'subtask', (string) $x->id(), 'Two'), $look($user)];
        },
    ],
    'two tasks moved under the same parent' => [
        'set' => static function () use ($newUser, $newTask, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'), $z = $newTask($user, 'Z'));

            return [$by($user, 'nest', (string) $x->id(), (string) $z->id()), $by($user, 'nest', (string) $y->id(), (string) $z->id()), $look($user)];
        },
    ],
    'a task set to repeat while it is moved under another' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'edit', (string) $x->id(), null, true), $by($user, 'nest', (string) $x->id(), (string) $y->id()), $look($user)];
        },
    ],
    'a project changed in the editor while a subtask is added' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $home = $newProject($user, 'Home');
            $save($x = $newTask($user, 'X'));

            return [$by($user, 'edit', (string) $x->id(), (string) $home->id()), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a project changed through the public API while a subtask is added' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $home = $newProject($user, 'Home');
            $save($x = $newTask($user, 'X'));

            return [$by($user, 'patch', (string) $x->id(), (string) $home->id()), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a project changed while the task is moved under another' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $home = $newProject($user, 'Home');
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'edit', (string) $x->id(), (string) $home->id()), $by($user, 'nest', (string) $x->id(), (string) $y->id()), $look($user)];
        },
    ],
    'a parent\'s project changed while a task is moved under it' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $home = $newProject($user, 'Home');
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'edit', (string) $y->id(), (string) $home->id()), $by($user, 'nest', (string) $x->id(), (string) $y->id()), $look($user)];
        },
    ],
    'a task deleted while a subtask is added to it' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'));

            return [$by($user, 'delete', (string) $x->id()), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a task deleted while another is moved under it' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $save($x = $newTask($user, 'X'), $y = $newTask($user, 'Y'));

            return [$by($user, 'delete', (string) $y->id()), $by($user, 'nest', (string) $x->id(), (string) $y->id()), $look($user)];
        },
    ],
    'a task planned with its subtasks while a subtask is added' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $x = $newTask($user, 'X');
            $x->planFor(Day::of('2030-01-01'));
            $x->addSubtask('One', new DateTimeImmutable());
            $save($x);

            return [$by($user, 'plan', (string) $x->id(), '2030-02-01'), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a parent sorted with its subtasks while a subtask is added' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $x = $newTask($user, 'X');
            $x->addSubtask('One', new DateTimeImmutable());
            $save($x);

            return [$by($user, 'classify', (string) $x->id(), 'schedule'), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
    'a parent dragged to a quadrant with its subtasks while a subtask is added' => [
        'set' => static function () use ($newUser, $newTask, $newProject, $save, $by, $look): array {
            $user = $newUser();
            $x = $newTask($user, 'X');
            $x->addSubtask('One', new DateTimeImmutable());
            $save($x);

            return [$by($user, 'reorder', 'schedule', [(string) $x->id()]), $by($user, 'subtask', (string) $x->id(), 'Step'), $look($user)];
        },
    ],
];

$set = static function (array $scenario) use ($em): array {
    $scenario['set'] = static function () use ($em, $scenario): array {
        $em->clear();

        return $scenario['set']();
    };

    return $scenario;
};

[$shard, $shards] = explode('/', getenv('SHARD') ?: '0/1');
$mine = array_filter(array_keys($scenarios), static fn (int $index): bool => $index % (int) $shards === (int) $shard, \ARRAY_FILTER_USE_KEY);
$scenarios = array_intersect_key($scenarios, array_flip($mine));

exit(0 === checkScenarios(new Interleaver($database), array_map($set, $scenarios), ($argv[1] ?? '') ?: null) ? 0 : 1);
