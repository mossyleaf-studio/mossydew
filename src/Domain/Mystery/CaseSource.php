<?php

declare(strict_types=1);

namespace App\Domain\Mystery;

interface CaseSource
{
    public function generate(): Blueprint;
}
