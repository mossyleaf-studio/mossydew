<?php

declare(strict_types=1);

use App\Identity\Domain\User;
use App\Identity\Infrastructure\Security\SecurityUser;
use App\Kernel;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Container\ContainerInterface;
use Symfony\Component\Dotenv\Dotenv;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;

const ROOT = __DIR__.'/../../../..';

require ROOT.'/vendor/autoload.php';

$_SERVER['APP_ENV'] = $_ENV['APP_ENV'] = 'test';
$_SERVER['APP_DEBUG'] = $_ENV['APP_DEBUG'] = '0';
(new Dotenv())->bootEnv(ROOT.'/.env');

function kernel(): Kernel
{
    $kernel = new Kernel('test', false);
    $kernel->boot();

    return $kernel;
}

function services(Kernel $kernel): ContainerInterface
{
    return $kernel->getContainer()->get('test.service_container');
}

function em(ContainerInterface $services): EntityManagerInterface
{
    return $services->get(EntityManagerInterface::class);
}

function actAs(ContainerInterface $services, string $user): void
{
    $securityUser = SecurityUser::fromUser(em($services)->find(User::class, Symfony\Component\Uid\Ulid::fromString($user)));
    $services->get('security.token_storage')->setToken(new UsernamePasswordToken($securityUser, 'main', $securityUser->getRoles()));
}
