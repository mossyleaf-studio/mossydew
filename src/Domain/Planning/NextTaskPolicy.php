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
    public function suggest(array $open, \DateTimeImmutable $today, bool $lowEnergy = false): array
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

        $suggestions = array_merge(...array_values($tiers));

        return $lowEnergy ? self::smallFirst($suggestions) : $suggestions;
    }

    /**
     * @param list<NextSuggestion> $suggestions
     *
     * @return list<NextSuggestion>
     */
    private static function smallFirst(array $suggestions): array
    {
        $due = $small = $rest = [];
        foreach ($suggestions as $suggestion) {
            if (NextReason::Due === $suggestion->reason) {
                $due[] = $suggestion;
            } elseif (self::isSmall($suggestion->task)) {
                $small[] = new NextSuggestion($suggestion->task, NextReason::Small, $suggestion->dueOn);
            } else {
                $rest[] = $suggestion;
            }
        }

        return [...$due, ...$small, ...$rest];
    }

    private static function isSmall(Task $task): bool
    {
        return null !== $task->parent() || \in_array($task->estimateMinutes(), [5, 15], true);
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
