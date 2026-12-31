<?php

declare(strict_types=1);

namespace App\Gamification\Domain\Exception;

final class HerbariumComplete extends InvalidGameAction
{
    public function __construct()
    {
        parent::__construct('game.herbarium_complete');
    }
}
