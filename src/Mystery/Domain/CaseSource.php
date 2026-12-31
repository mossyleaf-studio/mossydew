<?php

declare(strict_types=1);

namespace App\Mystery\Domain;

interface CaseSource
{
    public function generate(): Blueprint;
}
