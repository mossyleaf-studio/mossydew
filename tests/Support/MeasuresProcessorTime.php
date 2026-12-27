<?php

declare(strict_types=1);

namespace App\Tests\Support;

trait MeasuresProcessorTime
{
    private static function cpuSeconds(): float
    {
        $usage = getrusage();
        self::assertNotFalse($usage);

        $seconds = 0.0;
        foreach (['ru_utime.tv_sec' => 1.0, 'ru_stime.tv_sec' => 1.0, 'ru_utime.tv_usec' => 1e-6, 'ru_stime.tv_usec' => 1e-6] as $field => $unit) {
            self::assertIsInt($usage[$field]);
            $seconds += $usage[$field] * $unit;
        }

        return $seconds;
    }
}
