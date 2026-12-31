<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Application;

use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Application\ChangeSettings\ChangeSettingsHandler;
use App\Identity\Application\ChooseLowEnergy\ChooseLowEnergyHandler;
use App\Identity\Application\SignIn\SignInHandler;
use App\Identity\Domain\Design;
use App\Identity\Domain\Exception\EmailAlreadyTaken;
use App\Identity\Domain\Exception\InvalidEmail;
use App\Identity\Domain\Language;
use App\Identity\Domain\Settings;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use Doctrine\DBAL\Exception\DriverException;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\Persistence\ManagerRegistry;
use Mossyleaf\SignIn\Application\SignIn;
use PHPUnit\Framework\Attributes\TestWith;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class AccountUseCasesTest extends KernelTestCase
{
    use ActsAsUser;
    use FreezesClock;

    protected function setUp(): void
    {
        self::freezeAt('2026-10-06 08:00 UTC');
    }

    public function testAFirstSignInCreatesTheUserAndTheirPlayer(): void
    {
        $user = $this->signIn(new SignIn('account-1', 'Louis@Example.com', 'Louis', timezone: 'Asia/Tokyo'));

        self::assertSame(['account-1', 'louis@example.com', 'Louis', 'Asia/Tokyo', null], [$user->accountId(), $user->email(), $user->displayName(), $user->settings()->timezone, $user->settings()->language]);
        $player = self::getContainer()->get(PlayerRepository::class)->of($user);
        self::assertSame([0, 1], [$player->xp(), $player->level()]);
        self::assertSame([1, 1, 1], self::accountRows());
    }

    public function testAFirstSignInOpensASmallGreenhouse(): void
    {
        $user = $this->signIn(new SignIn('account-1', 'louis@example.com', 'Louis'));

        $greenhouse = self::getContainer()->get(GreenhouseRepository::class)->of($user);
        self::assertSame([0, 2, 1, 0], [$greenhouse->dew(), \count($greenhouse->pots()), $greenhouse->facilities()->glasshouse, $greenhouse->yieldTenths()]);
    }

    public function testAFirstSignInFallsBackOnTheEmailAndParis(): void
    {
        $user = $this->signIn(new SignIn('account-1', 'fern@example.com', '  ', timezone: 'Mars/Olympus'));

        self::assertSame(['fern', 'Europe/Paris'], [$user->displayName(), $user->settings()->timezone]);
    }

    #[TestWith(["Fe\0rn\u{009F}", 'Fern'])]
    #[TestWith([" \0\u{0001} ", 'louis'])]
    #[TestWith(["\u{00A0}\u{3000}", 'louis'])]
    public function testADisplayNameLosesItsControlCharacters(string $name, string $expected): void
    {
        $user = $this->signIn(new SignIn('account-1', 'louis@example.com', $name, username: 'ignored'));

        self::assertSame($expected, $user->displayName());
    }

    public function testAFirstSignInKeepsAnOldTimezoneName(): void
    {
        $user = $this->signIn(new SignIn('account-1', 'fern@example.com', 'Fern', timezone: 'Asia/Calcutta'));

        self::assertSame('Asia/Calcutta', $user->settings()->timezone);
    }

    public function testAnAccountWithoutEmailCannotJoin(): void
    {
        try {
            $this->signIn(new SignIn('account-1', null));
            self::fail('The sign-in was not refused.');
        } catch (InvalidEmail) {
        }

        self::assertSame([0, 0, 0], self::accountRows());
    }

    public function testAFirstSignInLeavesNothingWhenThePlayerCannotBeSaved(): void
    {
        $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        $connection->executeStatement("CREATE FUNCTION refuse_player() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''no player''; END'");
        $connection->executeStatement('CREATE TRIGGER refuse_player BEFORE INSERT ON player FOR EACH ROW EXECUTE FUNCTION refuse_player()');

        try {
            $this->signIn(new SignIn('account-1', 'louis@example.com'));
            self::fail('The sign-in was not refused.');
        } catch (DriverException) {
        }

        self::assertSame([0, 0, 0], self::accountRows());

        $connection->executeStatement('DROP TRIGGER refuse_player ON player');
        self::getContainer()->get(ManagerRegistry::class)->resetManager();
        $this->signIn(new SignIn('account-1', 'louis@example.com'));

        self::assertSame([1, 1, 1], self::accountRows());
    }

    public function testAnExistingUserIsLinkedByEmailAndKeepsTheirData(): void
    {
        $existing = self::createUserFromBeforeAccounts('louis@example.com');

        $user = $this->signIn(new SignIn('account-1', ' LOUIS@example.com', 'Somebody else', timezone: 'Asia/Tokyo'));

        self::assertSame($existing->id()->toBase32(), $user->id()->toBase32());
        self::assertSame(['account-1', 'Louis', 'Europe/Paris'], [$user->accountId(), $user->displayName(), $user->settings()->timezone]);
        self::assertSame(1, self::getContainer()->get(PlayerRepository::class)->of($user)->level());
        self::assertSame([1, 1, 1], self::accountRows());
    }

    public function testTheAccountIsFoundAgainAfterItsEmailChanges(): void
    {
        $first = $this->signIn(new SignIn('account-1', 'louis@example.com'));
        $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        $connection->executeStatement('UPDATE player SET xp = 40');
        $connection->executeStatement('UPDATE greenhouse SET dew = 7');

        $again = $this->signIn(new SignIn('account-1', 'lou@example.com'));

        self::assertSame($first->id()->toBase32(), $again->id()->toBase32());
        self::assertSame('lou@example.com', $again->email());
        self::assertSame([1, 1, 1], self::accountRows());
        self::assertSame(40, self::getContainer()->get(PlayerRepository::class)->of($again)->xp());
        self::assertSame(7, self::getContainer()->get(GreenhouseRepository::class)->of($again)->dew());
    }

    public function testAnEmailAlreadyLinkedToAnotherAccountIsRefused(): void
    {
        $this->signIn(new SignIn('account-1', 'louis@example.com'));

        try {
            $this->signIn(new SignIn('account-2', 'louis@example.com'));
            self::fail('The sign-in was not refused.');
        } catch (EmailAlreadyTaken $refusal) {
            self::assertEquals(new EmailAlreadyTaken('louis@example.com')->getMessage(), $refusal->getMessage());
        }

        self::assertSame([1, 1, 1], self::accountRows());
    }

    public function testAnAccountCannotTakeTheEmailOfAnotherUser(): void
    {
        $this->signIn(new SignIn('account-1', 'louis@example.com'));
        $this->signIn(new SignIn('account-2', 'fern@example.com'));

        $this->expectExceptionObject(new EmailAlreadyTaken('louis@example.com'));

        $this->signIn(new SignIn('account-2', 'louis@example.com'));
    }

    public function testChangeSettingsSavesThemTogether(): void
    {
        $user = self::actAsNewUser();

        self::getContainer()->get(ChangeSettingsHandler::class)(['timezone' => 'Asia/Tokyo', 'language' => 'fr']);
        self::getContainer()->get(ChangeSettingsHandler::class)(['mysteries' => true]);

        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertEquals(new Settings('Asia/Tokyo', Language::French, mysteries: true), self::getContainer()->get(UserRepository::class)->get($user->id())->settings());
    }

    public function testChangeSettingsKeepsAChangeMadeMeanwhileOnAnotherDevice(): void
    {
        $user = self::actAsNewUser();
        $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        $connection->executeStatement("UPDATE app_user SET settings = settings || '{\"design\": \"cozy\"}' WHERE id = ?", [$user->id()->toRfc4122()]);

        self::getContainer()->get(ChangeSettingsHandler::class)(['adhdMode' => true]);

        self::assertEquals(new Settings(design: Design::Cozy, adhdMode: true), $user->settings());
    }

    public function testChooseLowEnergy(): void
    {
        $user = self::actAsNewUser();
        $day = new \DateTimeImmutable('2026-10-06 08:00 UTC');
        $nextDay = new \DateTimeImmutable('2026-10-07 08:00 UTC');

        self::getContainer()->get(ChooseLowEnergyHandler::class)(true);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        $reloaded = self::getContainer()->get(UserRepository::class)->get($user->id());
        self::assertTrue($reloaded->hasLowEnergy($day));
        self::assertFalse($reloaded->hasLowEnergy($nextDay));

        self::getContainer()->get(ChooseLowEnergyHandler::class)(false);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertFalse(self::getContainer()->get(UserRepository::class)->get($user->id())->hasLowEnergy($day));
    }

    /** @return list<int> */
    private static function accountRows(): array
    {
        $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();

        return array_map(
            static fn (string $table): int => (int) $connection->fetchOne('SELECT COUNT(*) FROM '.$table),
            ['app_user', 'player', 'greenhouse'],
        );
    }

    private function signIn(SignIn $command): User
    {
        $user = self::getContainer()->get(SignInHandler::class)($command);
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        return self::getContainer()->get(UserRepository::class)->get($user->id());
    }
}
