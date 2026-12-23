<?php

declare(strict_types=1);

namespace App\Application\Identity;

use App\Domain\Identity\Settings;

interface SettingsEditor
{
    /**
     * @param array<mixed> $changes
     */
    public function edit(Settings $settings, array $changes): Settings;
}
