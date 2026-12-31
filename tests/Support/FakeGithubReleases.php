<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Shared\Application\Changelog\PublishedReleases;
use App\Shared\Application\Changelog\Release;
use Symfony\Contracts\Service\ResetInterface;

final class FakeGithubReleases implements PublishedReleases, ResetInterface
{
    private bool $unavailable = false;

    public function reset(): void
    {
        $this->unavailable = false;
    }

    public function breakDown(): void
    {
        $this->unavailable = true;
    }

    public function latest(): ?array
    {
        if ($this->unavailable) {
            return null;
        }

        return [
            new Release('v2030.01.15.0900', '2030-01-15T09:00:00Z', implode("\n", [
                '### Features',
                '- **tasks:** Plan a whole week at once (#12)',
                '- **a-very-long-scope-name-that-never-breaks-on-its-own:** Show an exceptionally long subject, with https://example.test/an/address/long/enough/to/overflow/a/narrow/phone (#14)',
                '### Bug Fixes',
                '- **greenhouse:** Keep the dew count after a reload (#13)',
                '### Chores',
                '- Tidy the fixtures (#15)',
            ])),
            new Release('v2030.01.08.1000', '2030-01-08T10:00:00Z', "### Performance Improvements\n- **today:** One query per list (#9)"),
        ];
    }
}
