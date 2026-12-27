<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261226163447 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tasks: the day of the month a monthly or yearly series keeps';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task ADD series_day SMALLINT DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task DROP series_day');
    }
}
