<?php

declare(strict_types=1);

namespace App;

use App\Identity\Infrastructure\Security\SecurityUser;
use Symfony\Bundle\FrameworkBundle\Kernel\MicroKernelTrait;
use Symfony\Component\HttpKernel\Kernel as BaseKernel;

class Kernel extends BaseKernel
{
    use MicroKernelTrait;

    private const string FORMER_SECURITY_USER = 'App\\Infrastructure\\Security\\SecurityUser';

    public function boot(): void
    {
        if (!class_exists(self::FORMER_SECURITY_USER, false)) {
            class_alias(SecurityUser::class, self::FORMER_SECURITY_USER);
        }

        parent::boot();
    }

    /**
     * @return list<string> An array of allowed values for APP_ENV
     */
    private function getAllowedEnvs(): array
    {
        return ['prod', 'dev', 'test'];
    }
}
