<?php

declare(strict_types=1);

final class Lane
{
    /** @var resource */
    private $process;
    /** @var array<int, resource> */
    private array $pipes = [];

    public function __construct()
    {
        $this->process = proc_open(['php', __DIR__.'/worker.php'], [['pipe', 'r'], ['pipe', 'w'], \STDERR], $this->pipes);
    }

    public function send(array $job): int
    {
        fwrite($this->pipes[0], json_encode($job)."\n");

        return $this->read()['pid'];
    }

    public function go(): void
    {
        fwrite($this->pipes[0], "go\n");
    }

    public function read(): array
    {
        $line = fgets($this->pipes[1]);

        return json_decode(false === $line ? throw new RuntimeException('A worker died.') : $line, true) ?? throw new RuntimeException('A worker said: '.$line);
    }

    public function hasAnswer(int $microseconds): bool
    {
        $read = [$this->pipes[1]];
        $write = $except = null;

        return stream_select($read, $write, $except, 0, $microseconds) > 0;
    }
}

final class Interleaver
{
    private Lane $one;
    private Lane $two;

    public function __construct(private readonly PDO $database)
    {
        $this->one = new Lane();
        $this->two = new Lane();
    }

    /** @return array{string, string} */
    public function inTurn(array $first, array $second): array
    {
        $this->one->send([...$first, 'pause' => null]);
        $a = $this->one->read()['done'];
        $this->two->send([...$second, 'pause' => null]);

        return [$a, $this->two->read()['done']];
    }

    /** @return array{answers: array{string, string}, sql: string}|null */
    public function interrupt(array $first, int $pause, array $second): ?array
    {
        $this->one->send([...$first, 'pause' => $pause]);
        $said = $this->one->read();
        if (isset($said['done'])) {
            return null;
        }
        $pid = $this->two->send([...$second, 'pause' => null]);
        $blocked = $this->database->prepare('SELECT cardinality(pg_blocking_pids(?))');
        while (!$this->two->hasAnswer(2000)) {
            $blocked->execute([$pid]);
            if ((int) $blocked->fetchColumn() > 0) {
                break;
            }
        }
        $this->one->go();
        $a = $this->one->read()['done'];

        return ['answers' => [$a, $this->two->read()['done']], 'sql' => $said['paused']];
    }
}

function differences(array $seen, array $inTurns): array
{
    $closest = null;
    foreach ($inTurns as $inTurn) {
        $differing = [];
        foreach ($seen as $promise => $value) {
            if ($value !== $inTurn[$promise]) {
                $differing[$promise] = [json_encode($value), json_encode($inTurn[$promise])];
            }
        }
        if (null === $closest || count($differing) < count($closest)) {
            $closest = $differing;
        }
    }

    return $closest ?? [];
}

/**
 * @param array<string, array{known?: array<string, string>, set: Closure(): array{array, array, Closure(): array}}> $scenarios
 */
function checkScenarios(Interleaver $interleaver, array $scenarios, ?string $only = null): int
{
    $failures = 0;
    foreach ($scenarios as $name => $scenario) {
        if (null !== $only && !str_contains($name, $only)) {
            continue;
        }
        $inTurns = [];
        foreach ([[0, 1], [1, 0]] as $order) {
            [$one, $two, $look] = $scenario['set']();
            $jobs = [$one, $two];
            $answers = $interleaver->inTurn($jobs[$order[0]], $jobs[$order[1]]);
            $inTurns[] = ['answers' => 0 === $order[0] ? $answers : array_reverse($answers), ...$look()];
        }
        $runs = 0;
        $broken = [];
        $example = [];
        foreach ($jobs[0] === $jobs[1] ? [[0, 1]] : [[0, 1], [1, 0]] as $order) {
            for ($pause = 1;; ++$pause) {
                [$one, $two, $look] = $scenario['set']();
                $jobs = [$one, $two];
                $outcome = $interleaver->interrupt($jobs[$order[0]], $pause, $jobs[$order[1]]);
                if (null === $outcome) {
                    break;
                }
                ++$runs;
                $answers = 0 === $order[0] ? $outcome['answers'] : array_reverse($outcome['answers']);
                foreach (differences(['answers' => $answers, ...$look()], $inTurns) as $promise => [$seen, $wanted]) {
                    $broken[$promise] = ($broken[$promise] ?? 0) + 1;
                    $example[$promise] ??= sprintf("%s is stopped before its statement %d (%s),\n             %s runs, then the first goes on: %s is %s, one after the other gives %s", label($jobs[$order[0]]), $pause, mb_strimwidth($outcome['sql'], 0, 70, '…'), label($jobs[$order[1]]), $promise, $seen, $wanted);
                }
            }
        }
        $known = $scenario['known'] ?? [];
        $new = array_diff_key($broken, $known);
        $gone = array_diff_key($known, $broken);
        printf("%-5s %s (%d orders)\n", [] === $new && [] === $gone ? ([] === $broken ? 'ok' : 'KNOWN') : 'FAIL', $name, $runs);
        foreach ($broken as $promise => $count) {
            printf("      %s: wrong in %d of %d orders%s\n", $promise, $count, $runs, isset($known[$promise]) ? ', known bug '.$known[$promise] : '');
            if (!isset($known[$promise]) || null !== $only) {
                printf("        e.g. %s\n", $example[$promise]);
            }
        }
        foreach ($gone as $promise => $bug) {
            printf("      %s: right in every order now. Is bug %s fixed? Then take it off the known list of this scenario.\n", $promise, $bug);
        }
        $failures += [] === $new && [] === $gone ? 0 : 1;
    }

    return $failures;
}

function label(array $job): string
{
    return $job['op'].(isset($job['who']) ? ' by '.$job['who'] : '');
}
