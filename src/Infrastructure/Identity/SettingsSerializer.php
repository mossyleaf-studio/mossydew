<?php

declare(strict_types=1);

namespace App\Infrastructure\Identity;

use App\Application\Identity\SettingsEditor;
use App\Domain\Identity\Exception\InvalidSettings;
use App\Domain\Identity\Exception\InvalidUser;
use App\Domain\Identity\Settings;
use Symfony\Component\PropertyInfo\Extractor\ReflectionExtractor;
use Symfony\Component\Serializer\Exception\ExtraAttributesException;
use Symfony\Component\Serializer\Exception\MissingConstructorArgumentsException;
use Symfony\Component\Serializer\Exception\NotNormalizableValueException;
use Symfony\Component\Serializer\Mapping\Factory\ClassMetadataFactory;
use Symfony\Component\Serializer\Mapping\Loader\AttributeLoader;
use Symfony\Component\Serializer\Normalizer\AbstractNormalizer;
use Symfony\Component\Serializer\Normalizer\BackedEnumNormalizer;
use Symfony\Component\Serializer\Normalizer\PropertyNormalizer;
use Symfony\Component\Serializer\Serializer;

final readonly class SettingsSerializer implements SettingsEditor
{
    private Serializer $serializer;

    public function __construct()
    {
        $this->serializer = new Serializer([new BackedEnumNormalizer(), new PropertyNormalizer(new ClassMetadataFactory(new AttributeLoader()), propertyTypeExtractor: new ReflectionExtractor())]);
    }

    public function read(mixed $stored): Settings
    {
        $settings = new Settings();
        foreach (\is_array($stored) ? $stored : [] as $name => $value) {
            try {
                $settings = $this->edit($settings, [$name => $value]);
            } catch (InvalidUser) {
            }
        }

        return $settings;
    }

    public function edit(Settings $settings, array $changes): Settings
    {
        $current = (array) json_decode(json_encode($settings, \JSON_THROW_ON_ERROR), true);
        try {
            return $this->serializer->denormalize([...$current, ...$changes], Settings::class, context: [AbstractNormalizer::ALLOW_EXTRA_ATTRIBUTES => false]);
        } catch (ExtraAttributesException|MissingConstructorArgumentsException|NotNormalizableValueException) {
            throw new InvalidSettings();
        }
    }
}
