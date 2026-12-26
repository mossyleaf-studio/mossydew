<?php

declare(strict_types=1);

namespace App\Infrastructure\Persistence\Doctrine;

use App\Domain\Identity\ApiToken;
use App\Domain\Identity\ApiTokenRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Uid\Ulid;

final readonly class DoctrineApiTokenRepository implements ApiTokenRepository
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private OwnerScope $scope,
    ) {
    }

    public function add(ApiToken $token): void
    {
        $this->entityManager->persist($token);
    }

    public function remove(ApiToken $token): void
    {
        $this->entityManager->remove($token);
    }

    public function get(Ulid $id): ApiToken
    {
        return $this->scope->get(ApiToken::class, $id, 'api_token');
    }

    public function all(): array
    {
        return $this->scope->findBy(ApiToken::class, [], ['createdAt' => 'ASC', 'id' => 'ASC']);
    }

    public function withSecret(string $secret): ?ApiToken
    {
        return $this->entityManager->getRepository(ApiToken::class)->findOneBy(['hash' => ApiToken::hash($secret)]);
    }
}
