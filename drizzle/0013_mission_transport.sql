ALTER TABLE `online_vehicles` ADD `mission_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `one_vehicle_per_mission` ON `online_vehicles` (`game_id`,`mission_id`) WHERE "online_vehicles"."mission_id" IS NOT NULL;
--> statement-breakpoint
UPDATE online_pending_orders AS pending
SET status='cancelled'
WHERE status='pending' AND (
 (kind='purchase' AND json_extract(command_json,'$.catalogId') IN ('logistics-1','logistics-2','logistics-3'))
 OR (kind IN ('maintenance','resupply','refurbish') AND EXISTS (
  SELECT 1 FROM online_equipment AS kit
  WHERE kit.game_id=pending.game_id AND kit.id=pending.target AND kit.catalog_id IN ('logistics-1','logistics-2','logistics-3')
 ))
 OR (kind='start' AND EXISTS (
  SELECT 1 FROM json_each(pending.command_json,'$.equipmentIds') AS selected
  WHERE EXISTS (
   SELECT 1 FROM online_equipment AS kit
   WHERE kit.game_id=pending.game_id AND kit.id=selected.value AND kit.catalog_id IN ('logistics-1','logistics-2','logistics-3')
  ) OR EXISTS (
   SELECT 1 FROM online_pending_orders AS purchase
   WHERE purchase.game_id=pending.game_id AND purchase.kind='purchase'
   AND json_extract(purchase.command_json,'$.catalogId') IN ('logistics-1','logistics-2','logistics-3')
   AND substr(selected.value,1,length('kit-'||purchase.id||'-'))='kit-'||purchase.id||'-'
  )
 ))
);
