-- Preserve accumulated attributes, XP, familiarity and historical ledger entries.
UPDATE online_facility_activities SET status='cancelled' WHERE kind='training' AND status='active';
--> statement-breakpoint
DELETE FROM online_reservations WHERE kind='training';
--> statement-breakpoint
UPDATE online_pending_orders SET status='cancelled' WHERE status='pending' AND
 (kind='squad_training' OR (kind='activity' AND json_extract(command_json,'$.type')='training') OR (kind='upgrade' AND target='training'));
--> statement-breakpoint
DELETE FROM online_hq_modules WHERE type='training';
