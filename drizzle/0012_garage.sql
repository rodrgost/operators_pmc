CREATE TABLE `online_vehicles` (
	`game_id` text NOT NULL,
	`id` text NOT NULL,
	`catalog_id` text NOT NULL,
	`condition` integer NOT NULL,
	`status` text NOT NULL,
	`due_turn` integer,
	PRIMARY KEY(`game_id`, `id`),
	FOREIGN KEY (`game_id`) REFERENCES `online_games`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "vehicle_condition" CHECK("online_vehicles"."condition" BETWEEN 0 AND 100),
	CONSTRAINT "vehicle_status_due" CHECK(("online_vehicles"."status"='available' AND "online_vehicles"."due_turn" IS NULL) OR ("online_vehicles"."status" IN ('in_delivery','maintenance') AND "online_vehicles"."due_turn" IS NOT NULL))
);
