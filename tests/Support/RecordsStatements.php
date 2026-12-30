<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Symfony\Component\HttpKernel\KernelInterface;

trait RecordsStatements
{
    /** @param array<array-key, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return parent::createKernel(['debug' => true] + $options);
    }

    /**
     * @return list<string>
     */
    private function statements(\Closure $change): array
    {
        self::assertTrue(self::getContainer()->getParameter('kernel.debug'), 'only a debug kernel records statements');
        $queries = self::getContainer()->get('doctrine.debug_data_holder');
        $queries->reset();
        $change();

        return array_values(array_filter(array_column(array_merge([], ...array_values($queries->getData())), 'sql'), is_string(...)));
    }
}
