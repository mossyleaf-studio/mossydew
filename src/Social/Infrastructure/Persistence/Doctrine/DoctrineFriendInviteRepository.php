<?php

declare(strict_types=1);

namespace App\Social\Infrastructure\Persistence\Doctrine;

use App\Shared\Domain\Exception\NotFound;
use App\Social\Domain\FriendInvite;
use App\Social\Domain\FriendInviteRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Query;

final readonly class DoctrineFriendInviteRepository implements FriendInviteRepository
{
    public function __construct(private EntityManagerInterface $entityManager)
    {
    }

    public function add(FriendInvite $invite): void
    {
        $this->entityManager->persist($invite);
    }

    public function withSecret(string $secret): FriendInvite
    {
        return $this->entityManager->getRepository(FriendInvite::class)->findOneBy(['hash' => FriendInvite::hash($secret)])
            ?? throw new NotFound('invite', '');
    }

    public function lockedWithSecret(string $secret): FriendInvite
    {
        $invite = $this->entityManager->createQueryBuilder()
            ->select('invite')
            ->from(FriendInvite::class, 'invite')
            ->where('invite.hash = :hash')
            ->setParameter('hash', FriendInvite::hash($secret))
            ->getQuery()
            ->setLockMode(LockMode::PESSIMISTIC_WRITE)
            ->setHint(Query::HINT_REFRESH, true)
            ->getOneOrNullResult();

        return $invite instanceof FriendInvite ? $invite : throw new NotFound('invite', '');
    }
}
