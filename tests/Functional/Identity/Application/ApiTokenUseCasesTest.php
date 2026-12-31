<?php

declare(strict_types=1);

namespace App\Tests\Functional\Identity\Application;

use App\Identity\Application\CreateApiToken\CreateApiTokenHandler;
use App\Identity\Application\ListApiTokens\ListApiTokensHandler;
use App\Identity\Domain\Exception\DuplicateApiTokenName;
use App\Tests\Support\ActsAsUser;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class ApiTokenUseCasesTest extends KernelTestCase
{
    use ActsAsUser;

    public function testANameAlreadyUsedIsRefused(): void
    {
        self::actAsNewUser();
        $create = self::getContainer()->get(CreateApiTokenHandler::class);
        $create('MossyTrunk');

        try {
            $create('  MOSSYTRUNK ');
            self::fail('The duplicate name was accepted.');
        } catch (DuplicateApiTokenName $refused) {
            self::assertSame(['name' => 'MOSSYTRUNK'], $refused->parameters());
        }

        self::assertCount(1, self::getContainer()->get(ListApiTokensHandler::class)());
    }
}
