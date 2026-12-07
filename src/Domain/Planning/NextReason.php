<?php

declare(strict_types=1);

namespace App\Domain\Planning;

enum NextReason: string
{
    case Due = 'due';
    case Started = 'started';
    case DoFirst = 'do_first';
    case Schedule = 'schedule';
    case Unsorted = 'unsorted';
    case Delegate = 'delegate';
    case Eliminate = 'eliminate';
    case Small = 'small';

    public static function of(Task $item, \DateTimeImmutable $today): self
    {
        $due = $item->dueOn();

        return match (true) {
            null !== $due && $due <= $today => self::Due,
            $item->subtaskCount() > $item->openSubtaskCount() => self::Started,
            default => self::from($item->quadrant()->value ?? self::Unsorted->value),
        };
    }
}
