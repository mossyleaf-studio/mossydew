<?php

declare(strict_types=1);

namespace App\Gamification\Infrastructure\Persistence\Doctrine;

use App\Gamification\Domain\Player;
use App\Gamification\Domain\PlayerRepository;
use App\Identity\Domain\User;
use App\Shared\Domain\Exception\NotFound;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Query;
use Symfony\Bridge\Doctrine\Types\UlidType;

final readonly class DoctrinePlayerRepository implements PlayerRepository
{
    public function __construct(private EntityManagerInterface $entityManager)
    {
    }

    public function add(Player $player): void
    {
        $this->entityManager->persist($player);
    }

    public function of(User $owner): Player
    {
        return $this->entityManager->getRepository(Player::class)->findOneBy(['owner' => $owner])
            ?? throw new NotFound('player', (string) $owner->id());
    }

    public function lockedOf(User $owner): Player
    {
        foreach ($this->entityManager->getUnitOfWork()->getIdentityMap()[Player::class] ?? [] as $known) {
            if ($known instanceof Player && $known->owner()->id()->equals($owner->id())) {
                $this->entityManager->detach($known);
            }
        }
        $player = $this->entityManager->createQueryBuilder()
            ->select('player')
            ->from(Player::class, 'player')
            ->where('player.owner = :owner')
            ->setParameter('owner', $owner->id(), UlidType::NAME)
            ->getQuery()
            ->setLockMode(LockMode::PESSIMISTIC_WRITE)
            ->setHint(Query::HINT_REFRESH, true)
            ->getOneOrNullResult();

        return $player instanceof Player ? $player : throw new NotFound('player', (string) $owner->id());
    }
}
