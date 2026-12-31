<?php

declare(strict_types=1);

namespace App\Identity\Infrastructure\Identity;

use App\Identity\Domain\Theme;
use Symfony\Component\Serializer\Exception\NotNormalizableValueException;
use Symfony\Component\Serializer\Normalizer\DenormalizerInterface;

final readonly class ThemeDenormalizer implements DenormalizerInterface
{
    public function denormalize(mixed $data, string $type, ?string $format = null, array $context = []): Theme
    {
        if (!\is_array($data) || 2 !== \count($data) || !\is_string($data['background'] ?? null) || !\is_string($data['accent'] ?? null)) {
            throw new NotNormalizableValueException();
        }

        return new Theme($data['background'], $data['accent']);
    }

    public function supportsDenormalization(mixed $data, string $type, ?string $format = null, array $context = []): bool
    {
        return Theme::class === $type;
    }

    public function getSupportedTypes(?string $format): array
    {
        return [Theme::class => true];
    }
}
