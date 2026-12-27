<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Mystery;

use App\Domain\Mystery\Clue;
use App\Domain\Mystery\ClueKind;
use App\Domain\Mystery\Solver;
use App\Tests\Support\ReadyMadeCase;
use PHPUnit\Framework\TestCase;

final class ReadyMadeCaseTest extends TestCase
{
    public function testIsACaseTheGameCouldOpen(): void
    {
        $case = new ReadyMadeCase()->generate();
        $plan = $case->floorplan;

        self::assertSame([6, 36, 36, 6, 6, 6], [$plan->size, \count($plan->rooms), \count($plan->furniture), \count($case->people), \count($case->genders), \count($case->clues)]);
        self::assertEquals(new Clue(ClueKind::AloneWithMurderer, person: $case->victim), $case->clues[0]);
        self::assertEqualsCanonicalizing(range(0, 5), array_map(static fn (int $cell): int => intdiv($cell, 6), $case->solution));
        self::assertEqualsCanonicalizing(range(0, 5), array_map(static fn (int $cell): int => $cell % 6, $case->solution));
        self::assertFalse(array_any($case->solution, $plan->blocks(...)));
        self::assertNotNull($plan->murdererIn($case->solution, $case->victim));
        foreach ([...$case->rules, ...$case->clues] as $clue) {
            self::assertTrue($clue->holdsFor($plan, $case->solution, $case->genders), (string) json_encode($clue->toArray()));
        }
        self::assertSame(1, new Solver()->count($plan, $case->victim, $case->genders, [...$case->rules, ...$case->clues], 1_000_000));
    }
}
