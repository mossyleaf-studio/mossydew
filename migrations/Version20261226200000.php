<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261226200000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Tasks: days past the year 9999, which cannot be read, become 2099-12-31';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("UPDATE task SET planned_on = DATE '2099-12-31', updated_at = NOW() AT TIME ZONE 'UTC' WHERE planned_on > DATE '9999-12-31'");
        $this->addSql("UPDATE task SET due_on = DATE '2099-12-31', updated_at = NOW() AT TIME ZONE 'UTC' WHERE due_on > DATE '9999-12-31'");
    }

    public function down(Schema $schema): void
    {
    }
}
