<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261211100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'The settings of a user are saved together';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE app_user ADD settings JSONB DEFAULT NULL');
        $this->addSql(<<<'SQL'
            UPDATE app_user SET settings = jsonb_build_object(
                'timezone', timezone,
                'language', language,
                'theme', CASE WHEN theme_background IS NOT NULL AND theme_accent IS NOT NULL THEN jsonb_build_object('background', theme_background, 'accent', theme_accent) END,
                'design', design,
                'icons', icon_set,
                'mysteries', plays_mysteries,
                'adhdMode', adhd_mode
            )
            SQL);
        $this->addSql('ALTER TABLE app_user ALTER settings SET NOT NULL, DROP timezone, DROP language, DROP theme_background, DROP theme_accent, DROP design, DROP icon_set, DROP plays_mysteries, DROP adhd_mode');
    }

    public function down(Schema $schema): void
    {
        $this->addSql("ALTER TABLE app_user ADD timezone VARCHAR(64) DEFAULT NULL, ADD language VARCHAR(2) DEFAULT NULL, ADD theme_background VARCHAR(7) DEFAULT NULL, ADD theme_accent VARCHAR(7) DEFAULT NULL, ADD design VARCHAR(10) DEFAULT 'classic' NOT NULL, ADD icon_set VARCHAR(10) DEFAULT 'lucide' NOT NULL, ADD plays_mysteries BOOLEAN DEFAULT false NOT NULL, ADD adhd_mode BOOLEAN DEFAULT false NOT NULL");
        $this->addSql(<<<'SQL'
            UPDATE app_user SET
                timezone = COALESCE(settings->>'timezone', 'Europe/Paris'),
                language = settings->>'language',
                theme_background = settings->'theme'->>'background',
                theme_accent = settings->'theme'->>'accent',
                design = COALESCE(settings->>'design', 'classic'),
                icon_set = COALESCE(settings->>'icons', 'lucide'),
                plays_mysteries = COALESCE((settings->>'mysteries')::boolean, false),
                adhd_mode = COALESCE((settings->>'adhdMode')::boolean, false)
            SQL);
        $this->addSql('ALTER TABLE app_user ALTER timezone SET NOT NULL, DROP settings');
    }
}
