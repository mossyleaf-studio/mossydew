<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261224083136 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Last use of API tokens and completion date of deleted tasks';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE api_token ADD last_used_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('ALTER TABLE task_tombstone ADD completed_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE api_token DROP last_used_at');
        $this->addSql('ALTER TABLE task_tombstone DROP completed_at');
    }
}
