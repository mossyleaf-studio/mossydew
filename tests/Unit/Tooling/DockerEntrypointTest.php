<?php

declare(strict_types=1);

namespace App\Tests\Unit\Tooling;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;

final class DockerEntrypointTest extends TestCase
{
    private const array SECRETS = [
        'APP_SECRET' => 'app-secret-value',
        'OIDC_CLIENT_SECRET' => 'oidc-secret-value',
        'DEFAULT_URI' => 'https://dew.example.test',
    ];
    private const array SERVER = ['--config', '/etc/frankenphp/Caddyfile'];

    private string $bin;

    protected function setUp(): void
    {
        $this->bin = sys_get_temp_dir().'/entrypoint-'.bin2hex(random_bytes(6));
        mkdir($this->bin);
        foreach (['php', 'docker-php-entrypoint'] as $command) {
            file_put_contents($this->bin.'/'.$command, "#!/bin/sh\necho \"$command \$*\" >> \"\$(dirname \"\$0\")/calls\"\n");
            chmod($this->bin.'/'.$command, 0o755);
        }
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), glob($this->bin.'/*') ?: []);
        rmdir($this->bin);
    }

    /**
     * @return iterable<string, array{string, string|false}>
     */
    public static function missingSecrets(): iterable
    {
        foreach (array_keys(self::SECRETS) as $name) {
            yield $name.' empty' => [$name, ''];
            yield $name.' not set' => [$name, false];
        }
    }

    #[DataProvider('missingSecrets')]
    public function testTheServerDoesNotStartWithoutASecret(string $name, string|false $value): void
    {
        $process = $this->start(self::SERVER, [$name => $value] + self::SECRETS);

        self::assertSame(1, $process->getExitCode());
        self::assertSame($name." is empty: set it in the server's .env (deploy/.env.dist lists every variable).\n", $process->getErrorOutput());
        self::assertSame('', $process->getOutput());
        self::assertSame([], $this->calls());
    }

    public function testEveryMissingSecretIsNamedAtOnce(): void
    {
        $process = $this->start(self::SERVER, array_fill_keys(array_keys(self::SECRETS), ''));

        self::assertSame(1, $process->getExitCode());
        foreach (array_keys(self::SECRETS) as $name) {
            self::assertStringContainsString($name.' is empty', $process->getErrorOutput());
        }
    }

    public function testTheServerStartsWithItsSecretsAndNoErrorReporting(): void
    {
        $process = $this->start(self::SERVER, self::SECRETS + ['SENTRY_DSN' => false]);

        self::assertSame(0, $process->getExitCode(), $process->getErrorOutput());
        self::assertSame([
            'php bin/console dbal:run-sql -q SELECT 1',
            'php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration',
            'php bin/console cache:warmup',
            'docker-php-entrypoint '.implode(' ', self::SERVER),
        ], $this->calls());
    }

    public function testAnotherCommandRunsWithoutTheCheck(): void
    {
        $process = $this->start(['php', 'bin/console', 'about'], array_fill_keys(array_keys(self::SECRETS), ''));

        self::assertSame(0, $process->getExitCode(), $process->getErrorOutput());
        self::assertSame(['docker-php-entrypoint php bin/console about'], $this->calls());
    }

    /**
     * @param list<string>                $arguments
     * @param array<string, string|false> $env
     */
    private function start(array $arguments, array $env): Process
    {
        $process = new Process(
            ['sh', \dirname(__DIR__, 3).'/docker/php/docker-entrypoint.sh', ...$arguments],
            env: ['PATH' => $this->bin.':'.getenv('PATH')] + $env,
            timeout: 10,
        );
        $process->run();

        return $process;
    }

    /**
     * @return list<string>
     */
    private function calls(): array
    {
        return is_file($this->bin.'/calls') ? file($this->bin.'/calls', \FILE_IGNORE_NEW_LINES) ?: [] : [];
    }
}
