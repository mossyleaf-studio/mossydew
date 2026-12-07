<?php

declare(strict_types=1);

namespace App\Domain\Planning;

final readonly class NextTaskPolicy
{
    /**
     * @param list<Task> $open
     *
     * @return list<NextSuggestion>
     */
    public function suggest(array $open, \DateTimeImmutable $today): array
    {
        $listed = array_flip(array_map(static fn (Task $task): string => (string) $task->id(), $open));
        $tiers = array_fill_keys(array_map(static fn (NextReason $reason): string => $reason->value, NextReason::cases()), []);
        foreach ($open as $item) {
            $parent = $item->parent();
            if (null !== $parent && isset($listed[(string) $parent->id()])) {
                continue;
            }
            $reason = NextReason::of($item, $today);
            $tiers[$reason->value][] = new NextSuggestion(self::step($item), $reason, $item->dueOn());
        }

        return array_merge(...array_values($tiers));
    }

    private static function step(Task $item): Task
    {
        foreach ($item->subtasks() as $subtask) {
            if (!$subtask->isDone()) {
                return $subtask;
            }
        }

        return $item;
    }
}
