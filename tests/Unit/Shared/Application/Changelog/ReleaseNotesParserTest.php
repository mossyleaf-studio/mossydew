<?php

declare(strict_types=1);

namespace App\Tests\Unit\Shared\Application\Changelog;

use App\Shared\Application\Changelog\NoteItem;
use App\Shared\Application\Changelog\NoteSection;
use App\Shared\Application\Changelog\ReleaseNotesParser;
use PHPUnit\Framework\TestCase;

final class ReleaseNotesParserTest extends TestCase
{
    public function testSectionsHoldItemsWithTheirScopeAndPullRequest(): void
    {
        $sections = (new ReleaseNotesParser())->parse("### Features\n\n  - **tasks:** Plan a week (#12)  \r\n- Plain subject (#14)\n\n### Bug Fixes  \n\n* **today:** Keep the order (#13)\n");

        self::assertEquals([
            new NoteSection('Features', [new NoteItem('tasks', 'Plan a week', 12), new NoteItem(null, 'Plain subject', 14)]),
            new NoteSection('Bug Fixes', [new NoteItem('today', 'Keep the order', 13)]),
        ], $sections);
        self::assertSame(12, $sections[0]->items[0]->pullRequest);
    }

    public function testAnItemWithoutPullRequestKeepsItsText(): void
    {
        $sections = (new ReleaseNotesParser())->parse("### Chores\n- **ci:** Tidy (#abc) the fixtures\n- See (#3) again");

        self::assertEquals([new NoteSection('Chores', [new NoteItem('ci', 'Tidy (#abc) the fixtures', null), new NoteItem(null, 'See (#3) again', null)])], $sections);
    }

    public function testUnknownLinesStayPlainText(): void
    {
        $sections = (new ReleaseNotesParser())->parse("Intro with <script>alert(1)</script> and [a link](http://x)\n\n### Features\nloose line (#2)\n- **a:** <b>bold</b> (#1)\nnot - an item\n- tail # not a heading");

        self::assertEquals([
            new NoteSection('', [new NoteItem(null, 'Intro with <script>alert(1)</script> and [a link](http://x)', null)]),
            new NoteSection('Features', [new NoteItem(null, 'loose line (#2)', null), new NoteItem('a', '<b>bold</b>', 1), new NoteItem(null, 'not - an item', null), new NoteItem(null, 'tail # not a heading', null)]),
        ], $sections);
    }

    public function testABreakingItemKeepsItsNumberAndSaysSoWithoutAsterisks(): void
    {
        $sections = (new ReleaseNotesParser())->parse("- **api:** Drop the old field (#12) (**BREAKING**)\n- Rename it (**BREAKING**)\nloose (**BREAKING**)");

        self::assertEquals([new NoteSection('', [
            new NoteItem('api', 'Drop the old field (BREAKING)', 12),
            new NoteItem(null, 'Rename it (BREAKING)', null),
            new NoteItem(null, 'loose (BREAKING)', null),
        ])], $sections);
    }

    public function testCharactersHoldingTheNextLineByteAreNotCut(): void
    {
        $sections = (new ReleaseNotesParser())->parse('- ✅ Visit Ålesund (#1)');

        self::assertEquals([new NoteSection('', [new NoteItem(null, '✅ Visit Ålesund', 1)])], $sections);
    }

    public function testEmptyNotesAndEmptySectionsAreLeftOut(): void
    {
        self::assertSame([], (new ReleaseNotesParser())->parse(''));
        self::assertSame([], (new ReleaseNotesParser())->parse("\n\n### Features\n\n"));
    }
}
