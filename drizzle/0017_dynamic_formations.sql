-- D1 enforces foreign keys even during migrations. Move dependent rows before rebuilding their parent.
CREATE TABLE __formation_backup_online_equipment AS SELECT * FROM online_equipment;--> statement-breakpoint
CREATE TABLE __formation_backup_online_mission_assignments AS SELECT * FROM online_mission_assignments;--> statement-breakpoint
CREATE TABLE __formation_backup_online_decisions AS SELECT * FROM online_decisions;--> statement-breakpoint
CREATE TABLE __formation_backup_online_mission_reports AS SELECT * FROM online_mission_reports;--> statement-breakpoint
CREATE TABLE __formation_backup_online_mission_intelligence AS SELECT * FROM online_mission_intelligence;--> statement-breakpoint
CREATE TABLE __formation_backup_online_mission_equipment AS SELECT * FROM online_mission_equipment;--> statement-breakpoint
DROP TABLE online_mission_equipment;--> statement-breakpoint
DROP TABLE online_mission_intelligence;--> statement-breakpoint
DROP TABLE online_mission_reports;--> statement-breakpoint
DROP TABLE online_decisions;--> statement-breakpoint
DROP TABLE online_mission_assignments;--> statement-breakpoint
DROP TABLE online_equipment;--> statement-breakpoint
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
CREATE UNIQUE INDEX `one_mission_per_contract` ON `online_missions` (`game_id`,`contract_id`);--> statement-breakpoint
CREATE INDEX `missions_status` ON `online_missions` (`game_id`,`status`);--> statement-breakpoint
CREATE TABLE `online_equipment` (
	`game_id` text NOT NULL,
	`id` text NOT NULL,
	`catalog_id` text NOT NULL,
	`condition` integer NOT NULL,
	`supplies` integer NOT NULL,
	`status` text NOT NULL,
	`mission_id` text,
	`due_turn` integer,
	`task` text, service_json text,
	PRIMARY KEY(`game_id`, `id`),
	FOREIGN KEY (`game_id`) REFERENCES `online_games`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "equipment_bounds" CHECK("online_equipment"."condition" BETWEEN 0 AND 100 AND "online_equipment"."supplies" BETWEEN 0 AND 100),
	CONSTRAINT "equipment_status" CHECK("online_equipment"."status" IN ('in_delivery','available','reserved','in_use','maintenance','destroyed'))
);--> statement-breakpoint
INSERT INTO online_equipment (`game_id`, `id`, `catalog_id`, `condition`, `supplies`, `status`, `mission_id`, `due_turn`, `task`, `service_json`) SELECT `game_id`, `id`, `catalog_id`, `condition`, `supplies`, `status`, `mission_id`, `due_turn`, `task`, `service_json` FROM __formation_backup_online_equipment;--> statement-breakpoint
CREATE INDEX `equipment_status_due` ON `online_equipment` (`game_id`,`status`,`due_turn`);--> statement-breakpoint
DROP TABLE __formation_backup_online_equipment;--> statement-breakpoint
CREATE TABLE `online_mission_assignments` (
	`game_id` text NOT NULL,
	`mission_id` text NOT NULL,
	`operator_id` text NOT NULL,
	`assignment_type` text NOT NULL,
	`role` text NOT NULL,
	`snapshot_json` text NOT NULL,
	PRIMARY KEY(`game_id`, `mission_id`, `operator_id`),
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`game_id`,`operator_id`) REFERENCES `online_operators`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO online_mission_assignments (`game_id`, `mission_id`, `operator_id`, `assignment_type`, `role`, `snapshot_json`) SELECT `game_id`, `mission_id`, `operator_id`, `assignment_type`, `role`, `snapshot_json` FROM __formation_backup_online_mission_assignments;--> statement-breakpoint
DROP TABLE __formation_backup_online_mission_assignments;--> statement-breakpoint
CREATE TABLE `online_decisions` (
	`game_id` text NOT NULL,
	`id` text NOT NULL,
	`mission_id` text NOT NULL,
	`stage_index` integer NOT NULL,
	`created_turn` integer NOT NULL,
	`expires_turn` integer NOT NULL,
	`fallback_action` text NOT NULL,
	`chosen_action` text,
	`resolved_turn` integer,
	`status` text NOT NULL,
	PRIMARY KEY(`game_id`, `id`),
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO online_decisions (`game_id`, `id`, `mission_id`, `stage_index`, `created_turn`, `expires_turn`, `fallback_action`, `chosen_action`, `resolved_turn`, `status`) SELECT `game_id`, `id`, `mission_id`, `stage_index`, `created_turn`, `expires_turn`, `fallback_action`, `chosen_action`, `resolved_turn`, `status` FROM __formation_backup_online_decisions;--> statement-breakpoint
CREATE UNIQUE INDEX `one_decision_per_stage` ON `online_decisions` (`game_id`,`mission_id`,`stage_index`);--> statement-breakpoint
CREATE INDEX `decisions_deadline` ON `online_decisions` (`game_id`,`status`,`expires_turn`);--> statement-breakpoint
DROP TABLE __formation_backup_online_decisions;--> statement-breakpoint
CREATE TABLE `online_mission_reports` (
	`game_id` text NOT NULL,
	`id` text NOT NULL,
	`mission_id` text NOT NULL,
	`turn` integer NOT NULL,
	`summary_json` text NOT NULL,
	`audit_json` text NOT NULL,
	PRIMARY KEY(`game_id`, `id`),
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO online_mission_reports (`game_id`, `id`, `mission_id`, `turn`, `summary_json`, `audit_json`) SELECT `game_id`, `id`, `mission_id`, `turn`, `summary_json`, `audit_json` FROM __formation_backup_online_mission_reports;--> statement-breakpoint
CREATE INDEX `reports_mission_turn` ON `online_mission_reports` (`game_id`,`mission_id`,`turn`);--> statement-breakpoint
DROP TABLE __formation_backup_online_mission_reports;--> statement-breakpoint
CREATE TABLE `online_mission_intelligence` (
	`game_id` text NOT NULL,
	`mission_id` text NOT NULL,
	`snapshot_json` text NOT NULL,
	PRIMARY KEY(`game_id`, `mission_id`),
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO online_mission_intelligence (`game_id`, `mission_id`, `snapshot_json`) SELECT `game_id`, `mission_id`, `snapshot_json` FROM __formation_backup_online_mission_intelligence;--> statement-breakpoint
DROP TABLE __formation_backup_online_mission_intelligence;--> statement-breakpoint
CREATE TABLE `online_mission_equipment` (
	`game_id` text NOT NULL,
	`mission_id` text NOT NULL,
	`equipment_id` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`status` text NOT NULL,
	`returned_turn` integer,
	PRIMARY KEY(`game_id`, `mission_id`, `equipment_id`),
	FOREIGN KEY (`game_id`,`mission_id`) REFERENCES `online_missions`(`game_id`,`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`game_id`,`equipment_id`) REFERENCES `online_equipment`(`game_id`,`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO online_mission_equipment (`game_id`, `mission_id`, `equipment_id`, `snapshot_json`, `status`, `returned_turn`) SELECT `game_id`, `mission_id`, `equipment_id`, `snapshot_json`, `status`, `returned_turn` FROM __formation_backup_online_mission_equipment;--> statement-breakpoint
CREATE UNIQUE INDEX `one_kit_mission` ON `online_mission_equipment` (`game_id`,`equipment_id`) WHERE "online_mission_equipment"."status"='assigned';--> statement-breakpoint
DROP TABLE __formation_backup_online_mission_equipment;
