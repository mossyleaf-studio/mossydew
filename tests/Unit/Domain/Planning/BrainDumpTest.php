<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Planning;

use App\Domain\Planning\BrainDump;
use App\Domain\Planning\Exception\EmptyBrainDump;
use App\Domain\Planning\Exception\TooManyThoughts;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class BrainDumpTest extends TestCase
{
    /**
     * @param list<string> $expected
     */
    #[DataProvider('texts')]
    public function testSplitsTrimsAndSkipsBlankLinesInOrder(string $text, array $expected): void
    {
        self::assertSame($expected, BrainDump::lines($text));
    }

    /**
     * @return iterable<string, array{string, list<string>}>
     */
    public static function texts(): iterable
    {
        yield 'unix' => ["a\nb", ['a', 'b']];
        yield 'windows' => ["a\r\nb", ['a', 'b']];
        yield 'old mac' => ["a\rb", ['a', 'b']];
        yield 'blank and whitespace lines' => ["  a  \n\n \t \nb\n", ['a', 'b']];
        yield 'unicode whitespace lines' => ["a\n\u{00A0}\u{3000}\nb", ['a', 'b']];
        yield 'multibyte is never split' => ['Å ok', ['Å ok']];
    }

    public function testExactlyAHundredLinesPass(): void
    {
        self::assertCount(100, BrainDump::lines(implode("\n", array_map(static fn (int $i): string => "Thought $i", range(1, 100)))));
    }

    #[DataProvider('blanks')]
    public function testRejectsBlankText(string $text): void
    {
        $this->expectExceptionObject(new EmptyBrainDump());

        BrainDump::lines($text);
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function blanks(): iterable
    {
        yield 'empty' => [''];
        yield 'whitespace' => [" \n\t\r\n "];
        yield 'unicode whitespace' => ["\u{00A0}\n\u{3000}"];
    }

    public function testRejectsMoreThanAHundredLines(): void
    {
        $this->expectExceptionObject(new TooManyThoughts());

        BrainDump::lines(implode("\n", array_map(static fn (int $i): string => "Thought $i", range(1, 101))));
    }
}
