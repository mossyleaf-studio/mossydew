<?php

declare(strict_types=1);

namespace App\Tests\Unit\Identity\Infrastructure\Security;

use App\Identity\Domain\Settings;
use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Kernel;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Uid\Ulid;

final class SecurityUserTest extends TestCase
{
    public function testTheSessionKeepsWhoIsSignedInButNotTheirSettings(): void
    {
        $user = User::join('account', 'louis@example.com', 'Louis', 'Pacific/Auckland', new \DateTimeImmutable());

        $restored = unserialize(serialize(SecurityUser::fromUser($user)), ['allowed_classes' => [SecurityUser::class, Ulid::class]]);

        self::assertInstanceOf(SecurityUser::class, $restored);
        self::assertSame([(string) $user->id(), 'louis@example.com', 'Louis'], [(string) $restored->id, $restored->email, $restored->displayName]);
        self::assertEquals(new Settings(), $restored->settings);
    }

    public function testASessionStoredWhenItHeldTheSettingsStillOpens(): void
    {
        $id = new Ulid();
        $old = new \ReflectionClass(SecurityUser::class)->newInstanceWithoutConstructor();

        $old->__unserialize(['id' => (string) $id, 'email' => 'louis@example.com', 'displayName' => 'Louis', 'mysteries' => true, 'timezone' => 'Asia/Tokyo']);

        self::assertTrue($id->equals($old->id));
    }

    #[RunInSeparateProcess]
    public function testEveryBootKeepsTheFormerClassNameWithoutLookingForIt(): void
    {
        $former = 'App\Infrastructure\Security\SecurityUser';
        $asked = new \ArrayObject();
        spl_autoload_register(static function (string $class) use ($asked): void { $asked->append($class); });

        new Kernel('test', true)->boot();
        new Kernel('test', true)->boot();

        self::assertNotContains($former, $asked->getArrayCopy());
        self::assertTrue(class_exists($former, false));
        self::assertSame(SecurityUser::class, new \ReflectionClass($former)->getName());
    }
}
