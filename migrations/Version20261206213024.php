<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261206213024 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Users may switch on ADHD mode, off by default';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE app_user ADD adhd_mode BOOLEAN DEFAULT false NOT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE app_user DROP adhd_mode');
    }
}
