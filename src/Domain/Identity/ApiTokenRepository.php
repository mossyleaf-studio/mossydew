<?php

declare(strict_types=1);

namespace App\Domain\Identity;

use Symfony\Component\Uid\Ulid;

interface ApiTokenRepository
{
    public function add(ApiToken $token): void;

    public function remove(ApiToken $token): void;

    public function get(Ulid $id): ApiToken;

    /**
     * @return list<ApiToken>
     */
    public function all(): array;

    public function withSecret(string $secret): ?ApiToken;
}
