<?php

declare(strict_types=1);

namespace App\Domain\Gamification;

use App\Domain\Shared\Day;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Embeddable]
final readonly class Streak
{
    private const int REST_DAYS = 2;
    private const int WINDOW_DAYS = 7;

    public function __construct(
        #[ORM\Column]
        public int $current = 0,
        #[ORM\Column]
        public int $best = 0,
        #[ORM\Column(type: 'date_immutable', nullable: true)]
        public ?\DateTimeImmutable $lastActiveOn = null,
        #[ORM\Column(type: 'date_immutable', nullable: true)]
        public ?\DateTimeImmutable $restedBefore = null,
        #[ORM\Column(type: 'date_immutable', nullable: true)]
        public ?\DateTimeImmutable $restedOn = null,
    ) {
    }

    public function record(\DateTimeImmutable $day, bool $restDays = false): self
    {
        $day = Day::normalize($day);
        if (null !== $this->lastActiveOn && Day::normalize($this->lastActiveOn) >= $day) {
            return $this;
        }
        if (null === $this->lastActiveOn || !$this->continuesOn($day, $restDays)) {
            return new self(1, max($this->best, 1), $day);
        }
        $rested = $this->restedUntil($this->lastActiveOn, $day);
        $current = $this->current + 1;

        return new self($current, max($this->best, $current), $day, $rested[\count($rested) - 2] ?? null, $rested[\count($rested) - 1] ?? null);
    }

    public function asOf(\DateTimeImmutable $today, bool $restDays = false): int
    {
        return $this->continuesOn(Day::normalize($today), $restDays) ? $this->current : 0;
    }

    private function continuesOn(\DateTimeImmutable $day, bool $restDays): bool
    {
        if (null === $this->lastActiveOn) {
            return false;
        }
        $gap = Day::daysBetween($this->lastActiveOn, $day);

        return $gap <= 1 || ($restDays && $gap <= self::REST_DAYS + 1 && self::spaced($this->restedUntil($this->lastActiveOn, $day)));
    }

    /**
     * @return list<\DateTimeImmutable>
     */
    private function restedUntil(\DateTimeImmutable $lastActiveOn, \DateTimeImmutable $day): array
    {
        $rested = array_values(array_filter([$this->restedBefore, $this->restedOn]));
        for ($missed = Day::normalize($lastActiveOn)->modify('+1 day'); $missed < $day; $missed = $missed->modify('+1 day')) {
            $rested[] = $missed;
        }

        return $rested;
    }

    /**
     * @param list<\DateTimeImmutable> $rested
     */
    private static function spaced(array $rested): bool
    {
        for ($i = self::REST_DAYS; $i < \count($rested); ++$i) {
            if (Day::daysBetween($rested[$i - self::REST_DAYS], $rested[$i]) < self::WINDOW_DAYS) {
                return false;
            }
        }

        return true;
    }
}
