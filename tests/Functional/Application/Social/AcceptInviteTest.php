<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Social;

use App\Application\Social\AcceptInvite\AcceptInviteHandler;
use App\Domain\Identity\User;
use App\Domain\Social\Exception\AlreadyFriends;
use App\Domain\Social\Exception\InviteAlreadyUsed;
use App\Domain\Social\FriendInvite;
use App\Domain\Social\FriendInviteRepository;
use App\Domain\Social\Friendship;
use App\Domain\Social\FriendshipRepository;
use App\Tests\Support\ActsAsUser;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Clock\Clock;

final class AcceptInviteTest extends KernelTestCase
{
    use ActsAsUser;

    private const string SECRET = 'one-link';

    private User $inviter;

    private User $me;

    protected function setUp(): void
    {
        $this->inviter = self::createUser();
        $this->me = self::actAsNewUser();
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->persist(FriendInvite::send($this->inviter, self::SECRET, Clock::get()->now()));
        $entityManager->flush();
    }

    public function testAcceptingWaitsForTheOneBeforeIt(): void
    {
        $queries = self::getContainer()->get('doctrine.debug_data_holder');
        $queries->reset();

        $this->accept();

        $sql = array_column(array_merge([], ...array_values($queries->getData())), 'sql');
        self::assertNotSame([], preg_grep('/\bFROM friend_invite\b.*\bFOR UPDATE\b/s', array_filter($sql, is_string(...))));
    }

    public function testALinkUsedMeanwhileIsRefused(): void
    {
        $other = self::createUser();
        self::getContainer()->get(FriendInviteRepository::class)->withSecret(self::SECRET);
        self::getContainer()->get(Connection::class)->executeStatement('UPDATE friend_invite SET accepted_by_id = ?', [$other->id()->toRfc4122()]);

        try {
            $this->accept();
            self::fail('A used link was accepted.');
        } catch (InviteAlreadyUsed) {
        }

        self::assertNull(self::getContainer()->get(FriendshipRepository::class)->between($this->me, $this->inviter));
    }

    public function testARefusedLinkCanStillBeAcceptedBySomeoneElse(): void
    {
        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $entityManager->persist(Friendship::between($this->me, $this->inviter, Clock::get()->now()));
        $entityManager->flush();

        try {
            $this->accept();
            self::fail('Friends became friends twice.');
        } catch (AlreadyFriends) {
        }
        $other = self::actAsNewUser();
        $this->accept();

        self::assertNotNull(self::getContainer()->get(FriendshipRepository::class)->between($other, $this->inviter));
    }

    private function accept(): void
    {
        self::getContainer()->get(AcceptInviteHandler::class)(self::SECRET);
    }
}
