<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Planning;

use App\Domain\Planning\EarlierSpread;
use App\Domain\Shared\Day;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class EarlierSpreadTest extends TestCase
{
    #[DataProvider('cases')]
    public function testDayFor(int $position, string $today, ?string $dueOn, string $expected): void
    {
        self::assertEquals(Day::of($expected), EarlierSpread::dayFor($position, Day::of($today), null === $dueOn ? null : Day::of($dueOn)));
    }

    /**
     * @return iterable<string, array{int, string, ?string, string}>
     */
    public static function cases(): iterable
    {
        yield 'first of three tomorrow' => [0, '2026-10-06', null, '2026-10-07'];
        yield 'third of three tomorrow' => [2, '2026-10-06', null, '2026-10-07'];
        yield 'fourth the day after' => [3, '2026-10-06', null, '2026-10-08'];
        yield 'seventh three days on' => [6, '2026-10-06', null, '2026-10-09'];
        yield 'capped at the deadline' => [3, '2026-10-06', '2026-10-07', '2026-10-07'];
        yield 'deadline later, no cap' => [3, '2026-10-06', '2026-10-20', '2026-10-08'];
        yield 'a deadline out of range does not cap' => [0, '2026-10-06', '1999-01-01', '2026-10-07'];
        yield 'month boundary' => [3, '2026-10-31', null, '2026-11-02'];
    }
}
