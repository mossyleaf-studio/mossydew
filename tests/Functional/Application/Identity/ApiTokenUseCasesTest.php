<?php

declare(strict_types=1);

namespace App\Tests\Functional\Application\Identity;

use App\Application\Identity\CreateApiToken\CreateApiTokenHandler;
use App\Application\Identity\ListApiTokens\ListApiTokensHandler;
use App\Domain\Identity\Exception\DuplicateApiTokenName;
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
