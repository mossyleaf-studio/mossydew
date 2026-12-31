<?php

declare(strict_types=1);

namespace App\Gamification\Infrastructure\Persistence\Doctrine;

use App\Gamification\Domain\Herbarium\Species;
use App\Gamification\Domain\Herbarium\Specimen;
use App\Gamification\Domain\Herbarium\SpecimenRepository;
use App\Identity\Domain\User;
use Doctrine\ORM\EntityManagerInterface;

final readonly class DoctrineSpecimenRepository implements SpecimenRepository
{
    public function __construct(private EntityManagerInterface $entityManager)
    {
    }

    public function add(Specimen $specimen): void
    {
        $this->entityManager->persist($specimen);
    }

    public function of(User $owner): array
    {
        return $this->entityManager->getRepository(Specimen::class)->findBy(['owner' => $owner], ['collectedAt' => 'ASC', 'id' => 'ASC']);
    }

    public function ofSpecies(User $owner, Species $species): ?Specimen
    {
        return $this->entityManager->getRepository(Specimen::class)->findOneBy(['owner' => $owner, 'species' => $species->slug]);
    }
}
