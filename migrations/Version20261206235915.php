<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206235915 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tasks carry an optional duration estimate (ADHD mode)';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task ADD estimate_minutes SMALLINT DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE task DROP estimate_minutes');
    }
}
