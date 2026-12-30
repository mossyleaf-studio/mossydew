<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261230000000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Task titles sort alphabetically as in the browser';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task ALTER title TYPE VARCHAR(200) COLLATE "und-x-icu"');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task ALTER title TYPE VARCHAR(200) COLLATE "default"');
    }
}
