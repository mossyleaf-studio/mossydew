<?php

declare(strict_types=1);

namespace App\Domain\Identity;

use App\Domain\Identity\Exception\UnknownTimezone;

final readonly class Settings
{
    public function __construct(
        public string $timezone = 'Europe/Paris',
        public ?Language $language = null,
        public ?Theme $theme = null,
        public Design $design = Design::Classic,
        public IconSet $icons = IconSet::Lucide,
        public bool $mysteries = false,
        public bool $adhdMode = false,
    ) {
        if (!User::knowsTimezone($timezone)) {
            throw new UnknownTimezone($timezone);
        }
    }
}
