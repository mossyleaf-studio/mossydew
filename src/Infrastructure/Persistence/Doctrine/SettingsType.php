<?php

declare(strict_types=1);

namespace App\Infrastructure\Persistence\Doctrine;

use App\Domain\Identity\Settings;
use App\Infrastructure\Identity\SettingsSerializer;
use Doctrine\DBAL\Platforms\AbstractPlatform;
use Doctrine\DBAL\Types\JsonbType;

final class SettingsType extends JsonbType
{
    public function convertToPHPValue(mixed $value, AbstractPlatform $platform): ?Settings
    {
        $stored = parent::convertToPHPValue($value, $platform);

        return null === $stored ? null : new SettingsSerializer()->read($stored);
    }
}
