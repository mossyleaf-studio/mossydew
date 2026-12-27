<?php

declare(strict_types=1);

require __DIR__.'/bootstrap.php';

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Driver\Connection as DriverConnection;
use Doctrine\DBAL\Driver\Middleware\AbstractConnectionMiddleware;
use Doctrine\DBAL\Driver\Middleware\AbstractStatementMiddleware;
use Doctrine\DBAL\Driver\Result;
use Doctrine\DBAL\Driver\Statement;

$operations = require __DIR__.'/operations.php';

function say(array $message): void
{
    fwrite(\STDOUT, json_encode($message, \JSON_INVALID_UTF8_SUBSTITUTE)."\n");
}

final class Pauser
{
    public int $statements = 0;

    public function __construct(private readonly ?int $pauseBefore)
    {
    }

    public function before(string $sql): void
    {
        if (++$this->statements === $this->pauseBefore) {
            say(['paused' => $sql]);
            fgets(\STDIN);
        }
    }
}

final class PausingStatement extends AbstractStatementMiddleware
{
    public function __construct(Statement $statement, private readonly Pauser $pauser, private readonly string $sql)
    {
        parent::__construct($statement);
    }

    public function execute(): Result
    {
        $this->pauser->before($this->sql);

        return parent::execute();
    }
}

final class PausingConnection extends AbstractConnectionMiddleware
{
    public function __construct(DriverConnection $connection, private readonly Pauser $pauser)
    {
        parent::__construct($connection);
    }

    public function prepare(string $sql): Statement
    {
        return new PausingStatement(parent::prepare($sql), $this->pauser, $sql);
    }

    public function query(string $sql): Result
    {
        $this->pauser->before($sql);

        return parent::query($sql);
    }

    public function exec(string $sql): int|string
    {
        $this->pauser->before($sql);

        return parent::exec($sql);
    }

    public function beginTransaction(): void
    {
        $this->pauser->before('BEGIN');
        parent::beginTransaction();
    }

    public function commit(): void
    {
        $this->pauser->before('COMMIT');
        parent::commit();
    }
}

while (false !== $line = fgets(\STDIN)) {
    $job = json_decode($line, true, flags: \JSON_THROW_ON_ERROR);
    $kernel = kernel();
    $services = services($kernel);
    $connection = em($services)->getConnection();
    say(['pid' => (int) $connection->fetchOne('SELECT pg_backend_pid()')]);
    $pauser = new Pauser($job['pause']);
    Closure::bind(function () use ($pauser): void {
        $this->_conn = new PausingConnection($this->_conn, $pauser);
    }, $connection, Connection::class)();
    try {
        if (null !== $job['user']) {
            actAs($services, $job['user']);
        }
        $operations[$job['op']]($services, ...$job['args']);
        $answer = 'ok';
    } catch (App\Domain\Shared\Exception\DomainException $refusal) {
        $answer = 'refused';
    } catch (Doctrine\DBAL\Exception\UniqueConstraintViolationException $violation) {
        $answer = preg_match('/"(project|api_token)_owner_name"/', $violation->getMessage()) ? 'refused' : 'crashed: '.strtok($violation->getMessage(), "\n");
    } catch (Throwable $failure) {
        $answer = 'crashed: '.strtok($failure->getMessage(), "\n");
    }
    $connection->close();
    $kernel->shutdown();
    say(['done' => $answer, 'statements' => $pauser->statements]);
}
