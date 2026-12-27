<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261223211009 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Personal API tokens, and the change date and deletions of tasks for the API';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE api_token (id UUID NOT NULL, name VARCHAR(60) NOT NULL, hash VARCHAR(64) NOT NULL, created_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, owner_id UUID NOT NULL, PRIMARY KEY (id))');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_7BA2F5EBD1B862B8 ON api_token (hash)');
        $this->addSql('CREATE UNIQUE INDEX api_token_owner_name ON api_token (owner_id, name)');
        $this->addSql('CREATE INDEX IDX_7BA2F5EB7E3C61F9 ON api_token (owner_id)');
        $this->addSql('CREATE TABLE task_tombstone (task_id UUID NOT NULL, external_id VARCHAR(120) DEFAULT NULL, deleted_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, owner_id UUID NOT NULL, PRIMARY KEY (task_id))');
        $this->addSql('CREATE INDEX task_tombstone_owner_deleted ON task_tombstone (owner_id, deleted_at)');
        $this->addSql('CREATE INDEX IDX_4DF888727E3C61F9 ON task_tombstone (owner_id)');
        $this->addSql('ALTER TABLE api_token ADD CONSTRAINT FK_7BA2F5EB7E3C61F9 FOREIGN KEY (owner_id) REFERENCES app_user (id) ON DELETE CASCADE NOT DEFERRABLE');
        $this->addSql('ALTER TABLE task_tombstone ADD CONSTRAINT FK_4DF888727E3C61F9 FOREIGN KEY (owner_id) REFERENCES app_user (id) ON DELETE CASCADE NOT DEFERRABLE');
        $this->addSql('ALTER TABLE task ADD updated_at TIMESTAMP(0) WITHOUT TIME ZONE DEFAULT NULL');
        $this->addSql('UPDATE task SET updated_at = COALESCE(completed_at, created_at)');
        $this->addSql('ALTER TABLE task ALTER updated_at SET NOT NULL');
        $this->addSql('CREATE INDEX task_owner_updated ON task (owner_id, updated_at)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE api_token DROP CONSTRAINT FK_7BA2F5EB7E3C61F9');
        $this->addSql('ALTER TABLE task_tombstone DROP CONSTRAINT FK_4DF888727E3C61F9');
        $this->addSql('DROP TABLE api_token');
        $this->addSql('DROP TABLE task_tombstone');
        $this->addSql('DROP INDEX task_owner_updated');
        $this->addSql('ALTER TABLE task DROP updated_at');
    }
}
