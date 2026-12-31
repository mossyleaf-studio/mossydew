<?php

declare(strict_types=1);

namespace App\Identity\Application;

use App\Identity\Domain\Settings;

interface SettingsEditor
{
    /**
     * @param array<mixed> $changes
     */
    public function edit(Settings $settings, array $changes): Settings;
}
