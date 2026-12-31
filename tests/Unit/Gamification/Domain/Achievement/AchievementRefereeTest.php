<?php

declare(strict_types=1);

namespace App\Tests\Unit\Gamification\Domain\Achievement;

use App\Gamification\Domain\Achievement\AchievementReferee;
use App\Gamification\Domain\Achievement\AchievementRule;
use App\Gamification\Domain\Achievement\PlayerStats;
use App\Gamification\Domain\Achievement\Rule\FirstDrop;
use App\Gamification\Domain\Achievement\Rule\LevelFive;
use App\Gamification\Domain\Achievement\Rule\TenTasks;
use App\Gamification\Domain\Achievement\Rule\ThreeDayStreak;
use PHPUnit\Framework\TestCase;

final class AchievementRefereeTest extends TestCase
{
    public function testReturnsOnlyRulesMetAndNotYetUnlocked(): void
    {
        $referee = new AchievementReferee(new \ArrayIterator([new FirstDrop(), new TenTasks(), new ThreeDayStreak(), new LevelFive()]));

        $newlyMet = $referee->newlyMet(new PlayerStats(tasksCompleted: 12, bestStreak: 1), ['first_drop']);

        self::assertSame(['ten_tasks'], array_map(static fn (AchievementRule $rule): string => $rule->id(), $newlyMet));
    }

    public function testNothingIsMetAtTheStart(): void
    {
        $referee = new AchievementReferee([new FirstDrop(), new TenTasks()]);

        self::assertSame([], $referee->newlyMet(new PlayerStats(), []));
        self::assertCount(2, $referee->rules());
    }
}
