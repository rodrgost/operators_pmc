PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_online_missions` (
	`game_id` text NOT NULL,
	`id` text NOT NULL,
	`contract_id` text NOT NULL,
	`squad_id` text,
	`leader_id` text NOT NULL,
	`deputy_id` text,
	`directives_json` text NOT NULL,
	`status` text NOT NULL,
	`started_turn` integer NOT NULL,
	`ended_turn` integer,
	`stage_index` integer NOT NULL,
	`stage_due_turn` integer NOT NULL,
	`delays` integer NOT NULL,
	`success_points` integer NOT NULL,
	`completed_stages` integer NOT NULL,
	`advance_cents` integer NOT NULL,
	`paid_cents` integer NOT NULL,
	`return_plan_json` text,
	PRIMARY KEY(`game_id`, `id`),
	FOREIGN KEY (`game_id`,`contract_id`) REFERENCES `online_contracts`(`game_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`game_id`,`squad_id`) REFERENCES `online_squads`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_online_missions`("game_id", "id", "contract_id", "squad_id", "leader_id", "deputy_id", "directives_json", "status", "started_turn", "ended_turn", "stage_index", "stage_due_turn", "delays", "success_points", "completed_stages", "advance_cents", "paid_cents", "return_plan_json") SELECT "game_id", "id", "contract_id", "squad_id", "leader_id", "deputy_id", "directives_json", "status", "started_turn", "ended_turn", "stage_index", "stage_due_turn", "delays", "success_points", "completed_stages", "advance_cents", "paid_cents", "return_plan_json" FROM `online_missions`;--> statement-breakpoint
DROP TABLE `online_missions`;--> statement-breakpoint
ALTER TABLE `__new_online_missions` RENAME TO `online_missions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `one_mission_per_contract` ON `online_missions` (`game_id`,`contract_id`);--> statement-breakpoint
CREATE INDEX `missions_status` ON `online_missions` (`game_id`,`status`);