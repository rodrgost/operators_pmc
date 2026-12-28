-- One advance may now cover a 31-day month. No table references online_commands; row order is kept because it breaks ties.
CREATE TABLE `__new_online_commands` (
	`game_id` text NOT NULL,
	`request_id` text NOT NULL,
	`payload_json` text NOT NULL,
	`requested_turns` integer NOT NULL,
	`processed_turns` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`last_turn` integer NOT NULL,
	`result_version` integer NOT NULL,
	PRIMARY KEY(`game_id`, `request_id`),
	FOREIGN KEY (`game_id`) REFERENCES `online_games`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "online_command_progress" CHECK("__new_online_commands"."processed_turns" BETWEEN 0 AND "__new_online_commands"."requested_turns" AND "__new_online_commands"."requested_turns" BETWEEN 1 AND 31),
	CONSTRAINT "online_command_status" CHECK("__new_online_commands"."status" IN ('processing','completed','interrupted','failed'))
);
--> statement-breakpoint
INSERT INTO `__new_online_commands`("game_id", "request_id", "payload_json", "requested_turns", "processed_turns", "status", "reason", "last_turn", "result_version") SELECT "game_id", "request_id", "payload_json", "requested_turns", "processed_turns", "status", "reason", "last_turn", "result_version" FROM `online_commands` ORDER BY rowid;--> statement-breakpoint
DROP TABLE `online_commands`;--> statement-breakpoint
ALTER TABLE `__new_online_commands` RENAME TO `online_commands`;