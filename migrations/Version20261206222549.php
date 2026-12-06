<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206222549 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Streaks remember their last two rest days (ADHD mode)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE player ADD streak_rested_before DATE DEFAULT NULL');
        $this->addSql('ALTER TABLE player ADD streak_rested_on DATE DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE player DROP streak_rested_before');
        $this->addSql('ALTER TABLE player DROP streak_rested_on');
    }
}
