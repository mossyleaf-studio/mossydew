<?php

declare(strict_types=1);

namespace App\Mystery\Domain;

use App\Identity\Domain\User;

interface InvestigationRepository
{
    public function add(Investigation $investigation): void;

    public function latestOf(User $owner): ?Investigation;

    public function openLockedOf(User $owner): ?Investigation;

    public function solvedCount(User $owner): int;

    public function receivedGift(User $owner): bool;
}
