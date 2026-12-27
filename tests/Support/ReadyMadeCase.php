<?php

declare(strict_types=1);

namespace App\Tests\Support;

use App\Domain\Mystery\Blueprint;
use App\Domain\Mystery\CaseSource;
use App\Domain\Mystery\Clue;
use App\Domain\Mystery\ClueKind;
use App\Domain\Mystery\Floorplan;
use App\Domain\Mystery\Furniture;
use App\Domain\Mystery\Gender;
use App\Domain\Mystery\RoomKind;

final readonly class ReadyMadeCase implements CaseSource
{
    public function generate(): Blueprint
    {
        $furniture = array_replace(array_fill(0, 36, null), [
            3 => Furniture::Bed,
            9 => Furniture::Lamp,
            10 => Furniture::Plant,
            12 => Furniture::Books,
            13 => Furniture::Books,
            20 => Furniture::Books,
            27 => Furniture::Armchair,
            29 => Furniture::Armchair,
            31 => Furniture::Armchair,
            33 => Furniture::Armchair,
        ]);

        return new Blueprint(
            new Floorplan(6, [
                1, 1, 1, 1, 0, 0,
                1, 1, 1, 0, 0, 0,
                1, 1, 1, 1, 1, 0,
                1, 1, 1, 1, 2, 2,
                1, 1, 2, 1, 2, 2,
                2, 2, 2, 2, 2, 2,
            ], [RoomKind::DiningRoom, RoomKind::Attic, RoomKind::MusicRoom], $furniture),
            ['Alder', 'Briar', 'Clover', 'Dill', 'Elder', 'Valerian'],
            [Gender::Male, Gender::Female, Gender::Female, Gender::Male, Gender::Male, Gender::Male],
            5,
            [14, 22, 11, 24, 3, 31],
            [
                new Clue(ClueKind::AloneWithMurderer, person: 5),
                new Clue(ClueKind::OnlyOn, person: 4, furniture: Furniture::Bed),
                new Clue(ClueKind::BesideFurniture, person: 2, furniture: Furniture::Plant),
                new Clue(ClueKind::SomeoneOn, person: 0, furniture: Furniture::Bed, gender: Gender::Male, then: new Clue(ClueKind::WestBy, person: 0, other: 4, number: 1)),
                new Clue(ClueKind::InColumn, person: 1, number: 4, then: new Clue(ClueKind::NorthBy, person: 1, other: 3, number: 1)),
                new Clue(ClueKind::SameDiagonal, person: 3, other: 0, then: new Clue(ClueKind::SomeoneOn, person: 3, furniture: Furniture::Bed, gender: Gender::Male)),
            ],
            [new Clue(ClueKind::EveryRoomOccupied), new Clue(ClueKind::GenderSeated, furniture: Furniture::Bed, number: 0, gender: Gender::Female)],
        );
    }
}
