<?php

declare(strict_types=1);

namespace App\Tests\Support;

trait RecordsStatements
{
    /**
     * @return list<string>
     */
    private function statements(\Closure $change): array
    {
        $queries = self::getContainer()->get('doctrine.debug_data_holder');
        $queries->reset();
        $change();

        return array_values(array_filter(array_column(array_merge([], ...array_values($queries->getData())), 'sql'), is_string(...)));
    }
}
