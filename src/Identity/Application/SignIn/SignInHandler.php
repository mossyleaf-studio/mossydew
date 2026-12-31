<?php

declare(strict_types=1);

namespace App\Identity\Application\SignIn;

use App\Gamification\Domain\Greenhouse\Greenhouse;
use App\Gamification\Domain\Greenhouse\GreenhouseRepository;
use App\Gamification\Domain\Player;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Domain\Exception\EmailAlreadyTaken;
use App\Identity\Domain\Exception\InvalidEmail;
use App\Identity\Domain\User;
use App\Identity\Domain\UserRepository;
use App\Shared\Application\Transaction;
use App\Shared\Domain\PlainText;
use Mossyleaf\SignIn\Application\SignIn;
use Psr\Clock\ClockInterface;

final readonly class SignInHandler
{
    private const string DEFAULT_TIMEZONE = 'Europe/Paris';

    public function __construct(
        private UserRepository $users,
        private PlayerRepository $players,
        private GreenhouseRepository $greenhouses,
        private ClockInterface $clock,
        private Transaction $transaction,
    ) {
    }

    public function __invoke(SignIn $command): User
    {
        $user = $this->users->findByAccountId($command->accountId) ?? $this->linkByEmail($command) ?? $this->join($command);
        if (null !== $command->email) {
            $this->followEmail($user, $command->email);
        }
        $this->transaction->commit();

        return $user;
    }

    private function linkByEmail(SignIn $command): ?User
    {
        if (null === $command->email) {
            return null;
        }

        $user = $this->users->findByEmail(User::normalizeEmail($command->email));
        if (null === $user) {
            return null;
        }
        if (null !== $user->accountId()) {
            throw new EmailAlreadyTaken($user->email());
        }
        $user->linkAccount($command->accountId);

        return $user;
    }

    private function join(SignIn $command): User
    {
        $email = User::normalizeEmail($command->email ?? throw new InvalidEmail(''));
        $user = User::join($command->accountId, $email, $this->displayName($command, $email), $this->timezone($command), $this->clock->now());
        $this->users->add($user);
        $this->players->add(Player::start($user));
        $this->greenhouses->add(Greenhouse::open($user));

        return $user;
    }

    private function followEmail(User $user, string $email): void
    {
        $email = User::normalizeEmail($email);
        if ($email === $user->email()) {
            return;
        }

        $holder = $this->users->findByEmail($email);
        if (null !== $holder && $holder !== $user) {
            throw new EmailAlreadyTaken($email);
        }
        $user->changeEmail($email);
    }

    private function displayName(SignIn $command, string $email): string
    {
        $name = trim(PlainText::of($command->name ?? $command->username ?? ''));

        return PlainText::isBlank($name) ? (string) strstr($email, '@', true) : $name;
    }

    private function timezone(SignIn $command): string
    {
        return User::knowsTimezone((string) $command->timezone) ? (string) $command->timezone : self::DEFAULT_TIMEZONE;
    }
}
