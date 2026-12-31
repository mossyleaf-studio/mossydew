<?php

declare(strict_types=1);

namespace App\Shared\Application\Changelog;

interface PublishedReleases
{
    /**
     * @return list<Release>|null
     */
    public function latest(): ?array;
}
