ALTER TABLE games ADD COLUMN daily_from_turn INTEGER NOT NULL DEFAULT 0;
UPDATE games SET daily_from_turn = current_turn;
INSERT INTO schema_migrations VALUES(4);
