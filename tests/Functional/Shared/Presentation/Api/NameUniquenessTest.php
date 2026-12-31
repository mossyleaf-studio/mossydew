<?php

declare(strict_types=1);

namespace App\Tests\Functional\Shared\Presentation\Api;

use App\Identity\Domain\ApiToken;
use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Planning\Domain\Project;
use App\Planning\Domain\ProjectColor;
use App\Tests\Support\Json;
use App\Tests\Support\RunsMigrations;
use App\Tests\Support\SignsInClient;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Uid\Ulid;

final class NameUniquenessTest extends WebTestCase
{
    use RunsMigrations;
    use SignsInClient;

    private const string MIGRATION = 'DoctrineMigrations\\Version20261227090000';

    #[TestWith(['Home', 'home'])]
    #[TestWith(['École', 'école'])]
    #[TestWith(['ΟΔΟΣ', 'οδος'])]
    public function testTheDatabaseRefusesASecondProjectOrTokenOfTheSameName(string $first, string $second): void
    {
        self::createClient();
        $user = self::createUser();
        $now = new \DateTimeImmutable();

        foreach ([
            static fn (string $name): object => Project::create($user, $name, ProjectColor::Moss, $now, 0),
            static fn (string $name): object => ApiToken::issue($user, $name, bin2hex(random_bytes(8)), $now),
        ] as $named) {
            self::entities()->persist($named($first));
            self::entities()->flush();
            self::database()->beginTransaction();
            try {
                $copy = $named($second);
                $table = $copy instanceof Project ? 'project' : 'api_token';
                $key = mb_strtolower($second);
                self::database()->executeStatement(
                    "INSERT INTO $table SELECT (jsonb_populate_record(r, jsonb_build_object('id', gen_random_uuid(), 'name', ?::text, 'name_key', ?::text".('project' === $table ? '' : ", 'hash', 'twin'").'))).* FROM '.$table.' r',
                    [$second, $key],
                );
                self::fail("$table accepted $second next to $first.");
            } catch (UniqueConstraintViolationException $refusal) {
                self::assertStringContainsString("{$table}_owner_name", $refusal->getMessage());
            } finally {
                self::database()->rollBack();
            }
        }
    }

    public function testTwoUsersCanUseTheSameNames(): void
    {
        $client = self::createClient();

        foreach ([self::createUser(), self::createUser()] as $user) {
            $client->loginUser(SecurityUser::fromUser($user));
            self::send($client, 'POST', '/api/projects', ['name' => 'Home']);
            self::send($client, 'POST', '/api/tokens', ['name' => 'Script']);
        }
    }

    public function testOnlyTheCaseOfANameCanChangeAndAnOldNameIsFreeAgain(): void
    {
        $client = self::signedInClient();
        $id = Json::string(self::send($client, 'POST', '/api/projects', ['name' => 'home']), 'id');

        self::send($client, 'PATCH', "/api/projects/$id", ['name' => 'Home', 'color' => 'moss']);
        self::send($client, 'PATCH', "/api/projects/$id", ['name' => 'Garden', 'color' => 'moss']);
        self::send($client, 'POST', '/api/projects', ['name' => 'HOME']);

        $client->jsonRequest('POST', '/api/projects', ['name' => 'garden']);
        self::assertResponseStatusCodeSame(422);
    }

    public function testANameThatGrowsOnceLowerCasedIsSaved(): void
    {
        $client = self::signedInClient();
        $name = str_repeat('İ', 60);

        self::assertSame($name, Json::string(self::send($client, 'POST', '/api/projects', ['name' => $name]), 'name'));
        self::send($client, 'POST', '/api/tokens', ['name' => $name]);
        $client->jsonRequest('POST', '/api/projects', ['name' => $name]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testTheMigrationRenamesTheLaterDuplicatesAndLosesNothing(): void
    {
        $client = self::createClient();
        $client->disableReboot();
        $user = self::createUser();
        $other = self::createUser();
        $client->loginUser(SecurityUser::fromUser($user));
        $kept = Json::string(self::send($client, 'POST', '/api/tokens', ['name' => 'Tok']), 'token');
        $renamed = Json::string(self::send($client, 'POST', '/api/tokens', ['name' => 'Spare']), 'token');
        $client->getCookieJar()->clear();
        $shared = Json::string(self::call($client, $kept, 'POST', '/api/v1/tasks', ['title' => 'Shared', 'externalId' => 'one']), 'id');

        self::migrate(self::MIGRATION, 'down');
        self::database()->executeStatement("UPDATE api_token SET name = 'tok', created_at = created_at + INTERVAL '1 hour' WHERE name = 'Spare'");
        $long = str_repeat('a', 60);
        $projects = [
            'first' => self::project($user, 'Home', 1),
            'second' => self::project($user, 'home', 2),
            'taken' => self::project($user, 'HOME (2)', 3),
            'third' => self::project($user, 'HOME', 4),
            'long' => self::project($user, $long, 1),
            'longer' => self::project($user, mb_strtoupper($long), 2),
            'theirs' => self::project($other, 'home', 5),
            'alone' => self::project($user, 'Work', 1),
        ];
        self::database()->executeStatement('UPDATE task SET project_id = ?', [$projects['second']]);
        $tasks = self::database()->fetchAllAssociative('SELECT id, project_id, external_id FROM task ORDER BY id');

        self::migrate(self::MIGRATION, 'up');

        $names = self::database()->fetchAllKeyValue('SELECT id, name FROM project ORDER BY id');
        self::assertCount(\count($projects), $names);
        self::assertSame([
            'first' => 'Home',
            'second' => 'home (3)',
            'taken' => 'HOME (2)',
            'third' => 'HOME (4)',
            'long' => $long,
            'longer' => str_repeat('A', 56).' (2)',
            'theirs' => 'home',
            'alone' => 'Work',
        ], array_map(static fn (string $id): mixed => $names[$id], $projects));
        self::assertSame($tasks, self::database()->fetchAllAssociative('SELECT id, project_id, external_id FROM task ORDER BY id'));
        self::assertSame([$shared], array_column(self::call($client, $kept, 'GET', '/api/v1/tasks?externalId=one'), 'id'));
        self::assertSame([], self::call($client, $renamed, 'GET', '/api/v1/tasks?externalId=one'));
        self::assertSame(['Tok', 'tok (2)'], self::database()->fetchFirstColumn('SELECT name FROM api_token ORDER BY created_at'));

        self::migrate(self::MIGRATION, 'down');
        self::migrate(self::MIGRATION, 'up');

        self::assertSame($names, self::database()->fetchAllKeyValue('SELECT id, name FROM project ORDER BY id'));
    }

    private static function project(User $user, string $name, int $day): string
    {
        $id = (new Ulid())->toRfc4122();
        self::database()->executeStatement(
            "INSERT INTO project (id, owner_id, name, color, created_at, position) VALUES (?, ?, ?, 'moss', ?, 0)",
            [$id, $user->id()->toRfc4122(), $name, "2026-10-0$day 08:00:00"],
        );

        return $id;
    }

    /**
     * @param array<string, mixed> $body
     *
     * @return array<mixed>
     */
    private static function send(KernelBrowser $client, string $method, string $url, array $body): array
    {
        $client->jsonRequest($method, $url, $body);
        self::assertResponseIsSuccessful();

        return Json::decode((string) $client->getResponse()->getContent());
    }
}
