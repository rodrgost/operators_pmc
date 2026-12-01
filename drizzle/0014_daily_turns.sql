ALTER TABLE online_games ADD COLUMN daily_from_turn INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE online_games SET daily_from_turn = current_turn;
