<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261227090000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Projects and API tokens: one per owner and lower-case name, later duplicates become "name (2)"';
    }

    public function up(Schema $schema): void
    {
        foreach (['project', 'api_token'] as $table) {
            $this->addSql("ALTER TABLE $table ADD name_key VARCHAR(120) DEFAULT NULL");
            $this->fillKeys($table);
            $this->addSql("ALTER TABLE $table ALTER name_key SET NOT NULL");
            $this->addSql("DROP INDEX {$table}_owner_name");
            $this->addSql("CREATE UNIQUE INDEX {$table}_owner_name ON $table (owner_id, name_key)");
        }
    }

    public function down(Schema $schema): void
    {
        foreach (['project', 'api_token'] as $table) {
            $this->addSql("DROP INDEX {$table}_owner_name");
            $this->addSql("CREATE UNIQUE INDEX {$table}_owner_name ON $table (owner_id, name)");
            $this->addSql("ALTER TABLE $table DROP name_key");
        }
    }

    private function fillKeys(string $table): void
    {
        /** @var list<array{id: string, owner_id: string, name: string}> $rows */
        $rows = $this->connection->fetchAllAssociative("SELECT id, owner_id, name FROM $table ORDER BY created_at, id");
        $taken = [];
        foreach ($rows as $row) {
            $taken[$row['owner_id']][mb_strtolower($row['name'])] = true;
        }

        $kept = [];
        foreach ($rows as ['id' => $id, 'owner_id' => $owner, 'name' => $name]) {
            if (isset($kept[$owner][mb_strtolower($name)])) {
                $name = self::freeName($name, $taken[$owner]);
                $taken[$owner][mb_strtolower($name)] = true;
            }
            $kept[$owner][mb_strtolower($name)] = true;
            $this->addSql("UPDATE $table SET name = ?, name_key = ? WHERE id = ?", [$name, mb_strtolower($name), $id]);
        }
    }

    /**
     * @param array<string, true> $taken
     */
    private static function freeName(string $name, array $taken): string
    {
        $number = 1;
        do {
            $suffix = ' ('.++$number.')';
            $candidate = rtrim(mb_substr($name, 0, 60 - mb_strlen($suffix))).$suffix;
        } while (isset($taken[mb_strtolower($candidate)]));

        return $candidate;
    }
}
