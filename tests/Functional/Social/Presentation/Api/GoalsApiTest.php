<?php

declare(strict_types=1);

namespace App\Tests\Functional\Social\Presentation\Api;

use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\Specimen;
use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Social\Domain\Friendship;
use App\Tests\Support\FreezesClock;
use App\Tests\Support\Json;
use App\Tests\Support\SignsInClient;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\TestWith;
use Random\Engine;
use Random\Randomizer;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class GoalsApiTest extends WebTestCase
{
    use FreezesClock;
    use SignsInClient;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testFriendsReachASharedGoalTogether(): void
    {
        $client = self::signedInClient();
        [$louis, $mira, $noa] = [self::createUser(), self::createUser(), self::createUser()];
        self::befriend($louis, $mira);

        self::as($client, $louis);
        $client->jsonRequest('POST', '/api/goals', ['title' => 'Two tasks', 'target' => 2, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $noa->id()]]);
        self::assertResponseStatusCodeSame(404, 'only friends join a goal');
        $client->jsonRequest('POST', '/api/goals', ['title' => 'Two tasks', 'target' => 0, 'endsOn' => 'soon', 'friendIds' => []]);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', '/api/goals', ['title' => " \0 ", 'target' => 2, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $mira->id()]]);
        self::assertResponseStatusCodeSame(422);
        $client->jsonRequest('POST', '/api/goals', ['title' => "Two\0 tasks", 'target' => 2, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $mira->id()]]);
        self::assertResponseStatusCodeSame(201);
        $goalId = Json::string(self::body($client), 'id');

        self::assertSame([], Json::array(self::complete($client, 'Mine'), 'goalsReached'));

        self::as($client, $mira);
        $client->jsonRequest('GET', '/api/friends');
        self::assertSame([1, 2, true], [Json::at(self::body($client), 'goals', 0, 'total'), Json::at(self::body($client), 'goals', 0, 'target'), Json::at(self::body($client), 'goals', 0, 'active')]);
        $client->jsonRequest('GET', '/api/greenhouse');
        $dewBefore = Json::int(self::body($client), 'dew');
        self::assertSame(['Two tasks'], Json::array(self::complete($client, 'Hers'), 'goalsReached'));

        $client->jsonRequest('GET', '/api/friends');
        self::assertSame([2, false], [Json::at(self::body($client), 'goals', 0, 'total'), Json::at(self::body($client), 'goals', 0, 'active')]);
        $client->jsonRequest('GET', '/api/herbarium');
        self::assertCount(1, array_filter(Json::array(self::body($client), 'specimens')));
        $client->jsonRequest('GET', '/api/greenhouse');
        self::assertGreaterThanOrEqual($dewBefore + 2, Json::int(self::body($client), 'dew'));
        $client->jsonRequest('GET', '/api/achievements');
        self::assertNotNull(array_column(self::body($client), 'unlockedAt', 'id')['common_ground']);

        self::as($client, $louis);
        $client->jsonRequest('GET', '/api/herbarium');
        self::assertCount(1, array_filter(Json::array(self::body($client), 'specimens')));

        self::as($client, $noa);
        $client->jsonRequest('POST', "/api/goals/$goalId/leave");
        self::assertResponseStatusCodeSame(404);
        self::as($client, $mira);
        $client->jsonRequest('POST', "/api/goals/$goalId/leave");
        self::assertResponseStatusCodeSame(204);
        $client->jsonRequest('GET', '/api/friends');
        self::assertSame([], Json::array(self::body($client), 'goals'));
    }

    public function testTheTotalKeepsWhatAMemberWhoLeftDid(): void
    {
        $client = self::signedInClient();
        [$louis, $mira] = [self::createUser(), self::createUser()];
        self::befriend($louis, $mira);
        self::as($client, $louis);
        $client->jsonRequest('POST', '/api/goals', ['title' => 'Three tasks', 'target' => 3, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $mira->id()]]);
        $goalId = Json::string(self::body($client), 'id');
        self::complete($client, 'Mine');
        $client->jsonRequest('POST', "/api/goals/$goalId/leave");
        self::assertResponseStatusCodeSame(204);
        $client->jsonRequest('POST', "/api/goals/$goalId/leave");
        self::assertResponseStatusCodeSame(404);

        self::as($client, $mira);
        $client->jsonRequest('GET', '/api/friends');
        self::assertSame(1, Json::at(self::body($client), 'goals', 0, 'total'));
        self::assertSame(1, Json::at(self::body($client), 'goals', 0, 'departed'));

        $client->jsonRequest('POST', "/api/goals/$goalId/leave");
        self::assertResponseStatusCodeSame(204);
        self::assertEquals(0, self::getContainer()->get(EntityManagerInterface::class)->getConnection()->fetchOne('SELECT COUNT(*) FROM shared_goal'));
    }

    public function testGoalsEndingTheSameDayKeepTheirPlace(): void
    {
        $client = self::signedInClient();
        [$louis, $mira] = [self::createUser(), self::createUser()];
        self::befriend($louis, $mira);
        self::as($client, $louis);
        foreach (['First', 'Second', 'Third'] as $title) {
            $client->jsonRequest('POST', '/api/goals', ['title' => $title, 'target' => 50, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $mira->id()]]);
            self::assertResponseStatusCodeSame(201);
        }
        self::getContainer()->get(EntityManagerInterface::class)->getConnection()->executeStatement("UPDATE shared_goal SET target = 60 WHERE title = 'First'");

        $client->jsonRequest('GET', '/api/friends');

        self::assertSame(['First', 'Second', 'Third'], array_column(Json::array(self::body($client), 'goals'), 'title'));
    }

    #[TestWith([2, 2])]
    #[TestWith([1, 1])]
    #[TestWith([0, 0])]
    public function testTwoGoalsReachedAtOncePayBoth(int $mossesLeft, int $mossesFound): void
    {
        [$client, $louis, $mira] = self::friendsOneTaskAwayFrom(['First', 'Second'], $mossesLeft);
        $before = [self::dew($client, $louis), self::dew($client, $mira)];

        self::as($client, $louis);
        $completion = self::complete($client, 'Mine');

        self::assertSame(['First', 'Second'], Json::array($completion, 'goalsReached'));
        self::assertSame($before[0] + Json::int($completion, 'dew', 'amount') + 2, self::dew($client, $louis));
        self::assertSame($before[1] + 2, self::dew($client, $mira));
        foreach ([$louis, $mira] as $member) {
            self::assertSame($mossesFound, self::mosses($client, $member) - (\count(SpeciesCatalog::all()) - $mossesLeft));
        }
        $client->jsonRequest('GET', '/api/friends');
        self::assertSame([false, false], array_column(Json::array(self::body($client), 'goals'), 'active'));
    }

    #[TestWith([2, 1, 2])]
    #[TestWith([1, 1, 1])]
    public function testALevelUpAndAGoalReachedAtOnceFindDifferentMosses(int $mossesLeft, int $fromLevelUp, int $mossesFound): void
    {
        [$client, $louis] = self::friendsOneTaskAwayFrom(['Goal'], $mossesLeft);
        self::getContainer()->get(EntityManagerInterface::class)->getConnection()->executeStatement('UPDATE player SET xp = 145 WHERE owner_id = ?', [$louis->id()->toRfc4122()]);
        $before = self::dew($client, $louis);

        self::as($client, $louis);
        $completion = self::complete($client, 'Mine');

        self::assertCount($fromLevelUp, Json::array($completion, 'newSpecies'));
        self::assertSame($before + Json::int($completion, 'dew', 'amount') + 1, self::dew($client, $louis));
        self::assertSame($mossesFound, self::mosses($client, $louis) - (\count(SpeciesCatalog::all()) - $mossesLeft));
    }

    /**
     * @param list<string> $titles
     *
     * @return array{KernelBrowser, User, User}
     */
    private static function friendsOneTaskAwayFrom(array $titles, int $mossesLeft): array
    {
        $client = self::signedInClient();
        $client->disableReboot();
        self::getContainer()->set(Randomizer::class, new Randomizer(new class implements Engine {
            public function generate(): string
            {
                return str_repeat("\0", 8);
            }
        }));
        [$louis, $mira] = [self::createUser(), self::createUser()];
        self::befriend($louis, $mira);
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        foreach ([$louis, $mira] as $member) {
            foreach (\array_slice(SpeciesCatalog::all(), $mossesLeft) as $species) {
                $entityManager->persist(Specimen::collect($member, $species, new \DateTimeImmutable()));
            }
        }
        $entityManager->flush();
        self::as($client, $louis);
        foreach ($titles as $title) {
            $client->jsonRequest('POST', '/api/goals', ['title' => $title, 'target' => 1, 'endsOn' => '2026-10-31', 'friendIds' => [(string) $mira->id()]]);
            self::assertResponseStatusCodeSame(201);
        }

        return [$client, $louis, $mira];
    }

    private static function dew(KernelBrowser $client, User $user): int
    {
        self::as($client, $user);
        $client->jsonRequest('GET', '/api/greenhouse');

        return Json::int(self::body($client), 'dew');
    }

    private static function mosses(KernelBrowser $client, User $user): int
    {
        self::as($client, $user);
        $client->jsonRequest('GET', '/api/herbarium');

        return \count(array_filter(Json::array(self::body($client), 'specimens')));
    }

    private static function befriend(User $one, User $other): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->persist(Friendship::between($one, $other, new \DateTimeImmutable()));
        $entityManager->flush();
    }

    private static function as(KernelBrowser $client, User $user): void
    {
        $client->loginUser(SecurityUser::fromUser($user));
    }

    /**
     * @return array<mixed>
     */
    private static function complete(KernelBrowser $client, string $title): array
    {
        $client->jsonRequest('POST', '/api/tasks', ['title' => $title]);
        $client->jsonRequest('POST', '/api/tasks/'.Json::string(self::body($client), 'id').'/complete');
        self::assertResponseIsSuccessful();

        return self::body($client);
    }

    /**
     * @return array<mixed>
     */
    private static function body(KernelBrowser $client): array
    {
        return Json::decode((string) $client->getResponse()->getContent());
    }
}
