<?php

declare(strict_types=1);

namespace App\Tests\Unit\Gamification\Domain\Herbarium;

use App\Gamification\Domain\Herbarium\Rarity;
use App\Gamification\Domain\Herbarium\Species;
use App\Gamification\Domain\Herbarium\SpeciesCatalog;
use App\Gamification\Domain\Herbarium\SpeciesDraw;
use PHPUnit\Framework\TestCase;
use Random\Engine\Mt19937;
use Random\Randomizer;

final class SpeciesDrawTest extends TestCase
{
    public function testDrawsOneSpeciesPerLevelCrossed(): void
    {
        self::assertCount(1, $this->draw()->draw(1, []));
        self::assertCount(2, $this->draw()->draw(2, []));
    }

    public function testDrawsNothingWithoutALevelCrossed(): void
    {
        self::assertSame([], $this->draw()->draw(0, []));
    }

    public function testNeverDrawsASpeciesAlreadyCollected(): void
    {
        $catalog = SpeciesCatalog::all();
        $collected = \array_slice($catalog, 0, \count($catalog) - 1);

        self::assertEquals([array_last($catalog)], $this->draw()->draw(1, $collected));
    }

    public function testDrawsNothingOnceTheHerbariumIsComplete(): void
    {
        self::assertSame([], $this->draw()->draw(1, SpeciesCatalog::all()));
    }

    public function testDrawsDistinctSpecies(): void
    {
        $drawn = $this->draw()->draw(\count(SpeciesCatalog::all()), []);

        self::assertCount(\count(SpeciesCatalog::all()), array_unique(array_map(static fn (Species $species): string => $species->slug, $drawn)));
    }

    public function testTheDrawIsRandom(): void
    {
        $first = new SpeciesDraw(new Randomizer(new Mt19937(1)))->draw(5, []);
        $second = new SpeciesDraw(new Randomizer(new Mt19937(2)))->draw(5, []);

        self::assertNotEquals($first, $second);
    }

    public function testCommonSpeciesTurnUpMoreOftenThanVeryRareOnes(): void
    {
        $draws = array_count_values(array_map(
            static fn (int $seed): string => new SpeciesDraw(new Randomizer(new Mt19937($seed)))->draw(1, [])[0]->rarity->value,
            range(1, 2_000),
        ));

        self::assertGreaterThan($draws[Rarity::Uncommon->value], $draws[Rarity::Common->value]);
        self::assertGreaterThan($draws[Rarity::Rare->value], $draws[Rarity::Uncommon->value]);
        self::assertGreaterThan($draws[Rarity::VeryRare->value], $draws[Rarity::Rare->value]);
        self::assertGreaterThan(0, $draws[Rarity::VeryRare->value]);
    }

    private function draw(): SpeciesDraw
    {
        return new SpeciesDraw(new Randomizer(new Mt19937(42)));
    }
}
