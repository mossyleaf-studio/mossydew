<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Identity;

use App\Application\Identity\ChangeTimezone\ChangeTimezoneHandler;
use App\Application\Identity\ChooseAdhdMode\ChooseAdhdModeHandler;
use App\Application\Identity\ChooseLanguage\ChooseLanguageHandler;
use App\Application\Identity\ChooseLowEnergy\ChooseLowEnergyHandler;
use App\Application\Identity\ChooseMysteries\ChooseMysteriesHandler;
use App\Application\Identity\SignIn\SignInHandler;
use App\Domain\Gamification\Greenhouse\GreenhouseRepository;
use App\Domain\Gamification\PlayerRepository;
use App\Domain\Identity\Exception\EmailAlreadyTaken;
use App\Domain\Identity\Exception\InvalidEmail;
use App\Domain\Identity\Language;
use App\Domain\Identity\User;
use App\Domain\Identity\UserRepository;
use App\Tests\Support\ActsAsUser;
use App\Tests\Support\FreezesClock;
use Doctrine\ORM\EntityManagerInterface;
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

        self::assertSame(['account-1', 'louis@example.com', 'Louis', 'Asia/Tokyo', null], [$user->accountId(), $user->email(), $user->displayName(), $user->timezone(), $user->language()]);
        $player = self::getContainer()->get(PlayerRepository::class)->of($user);
        self::assertSame([0, 1], [$player->xp(), $player->level()]);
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

        self::assertSame(['fern', 'Europe/Paris'], [$user->displayName(), $user->timezone()]);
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

        self::assertSame('Asia/Calcutta', $user->timezone());
    }

    public function testAnAccountWithoutEmailCannotJoin(): void
    {
        $this->expectExceptionObject(new InvalidEmail(''));

        $this->signIn(new SignIn('account-1', null));
    }

    public function testAnExistingUserIsLinkedByEmailAndKeepsTheirData(): void
    {
        $existing = self::createUserFromBeforeAccounts('louis@example.com');

        $user = $this->signIn(new SignIn('account-1', ' LOUIS@example.com', 'Somebody else', timezone: 'Asia/Tokyo'));

        self::assertSame($existing->id()->toBase32(), $user->id()->toBase32());
        self::assertSame(['account-1', 'Louis', 'Europe/Paris'], [$user->accountId(), $user->displayName(), $user->timezone()]);
        self::assertSame(1, self::getContainer()->get(PlayerRepository::class)->of($user)->level());
    }

    public function testTheAccountIsFoundAgainAfterItsEmailChanges(): void
    {
        $first = $this->signIn(new SignIn('account-1', 'louis@example.com'));

        $again = $this->signIn(new SignIn('account-1', 'lou@example.com'));

        self::assertSame($first->id()->toBase32(), $again->id()->toBase32());
        self::assertSame('lou@example.com', $again->email());
    }

    public function testAnEmailAlreadyLinkedToAnotherAccountIsRefused(): void
    {
        $this->signIn(new SignIn('account-1', 'louis@example.com'));

        $this->expectExceptionObject(new EmailAlreadyTaken('louis@example.com'));

        $this->signIn(new SignIn('account-2', 'louis@example.com'));
    }

    public function testAnAccountCannotTakeTheEmailOfAnotherUser(): void
    {
        $this->signIn(new SignIn('account-1', 'louis@example.com'));
        $this->signIn(new SignIn('account-2', 'fern@example.com'));

        $this->expectExceptionObject(new EmailAlreadyTaken('louis@example.com'));

        $this->signIn(new SignIn('account-2', 'louis@example.com'));
    }

    public function testChangeTimezoneAndLanguage(): void
    {
        $user = self::actAsNewUser();

        self::getContainer()->get(ChangeTimezoneHandler::class)('Asia/Tokyo');
        self::getContainer()->get(ChooseLanguageHandler::class)(Language::French);

        self::assertSame(['Asia/Tokyo', Language::French], [$user->timezone(), $user->language()]);
    }

    public function testChooseMysteries(): void
    {
        $user = self::actAsNewUser();
        self::assertFalse($user->playsMysteries());

        self::getContainer()->get(ChooseMysteriesHandler::class)(true);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertTrue(self::getContainer()->get(UserRepository::class)->get($user->id())->playsMysteries());

        self::getContainer()->get(ChooseMysteriesHandler::class)(false);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertFalse(self::getContainer()->get(UserRepository::class)->get($user->id())->playsMysteries());
    }

    public function testChooseAdhdMode(): void
    {
        $user = self::actAsNewUser();
        self::assertFalse($user->usesAdhdMode());

        self::getContainer()->get(ChooseAdhdModeHandler::class)(true);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertTrue(self::getContainer()->get(UserRepository::class)->get($user->id())->usesAdhdMode());

        self::getContainer()->get(ChooseAdhdModeHandler::class)(false);
        self::getContainer()->get(EntityManagerInterface::class)->clear();
        self::assertFalse(self::getContainer()->get(UserRepository::class)->get($user->id())->usesAdhdMode());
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

    private function signIn(SignIn $command): User
    {
        $user = self::getContainer()->get(SignInHandler::class)($command);
        self::getContainer()->get(EntityManagerInterface::class)->clear();

        return self::getContainer()->get(UserRepository::class)->get($user->id());
    }
}
