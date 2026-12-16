-- Refund only recorded, unfinished training and the active upgrade. Preserve history.
CREATE TEMP TABLE training_removal_refunds (game_id TEXT NOT NULL, source_id TEXT NOT NULL, amount_cents INTEGER NOT NULL, PRIMARY KEY(game_id, source_id));
--> statement-breakpoint
INSERT OR IGNORE INTO training_removal_refunds
SELECT l.game_id, l.source_id, -l.amount_cents
FROM online_ledger l
WHERE l.entry_type='operator_training' AND l.amount_cents<0
 AND EXISTS (SELECT 1 FROM online_reservations r WHERE r.game_id=l.game_id AND r.kind='training' AND l.source_id='facility:'||r.source_id)
 AND NOT EXISTS (SELECT 1 FROM online_ledger old WHERE old.game_id=l.game_id AND old.source_id=l.source_id AND old.entry_type='operator_activity_refund')
 AND NOT EXISTS (SELECT 1 FROM online_ledger refund WHERE refund.game_id=l.game_id AND refund.source_id=l.source_id AND refund.entry_type='training_removal_refund');
--> statement-breakpoint
INSERT OR IGNORE INTO training_removal_refunds
SELECT l.game_id, l.source_id, -l.amount_cents
FROM online_hq_modules m
JOIN online_actions a ON a.game_id=m.game_id AND json_extract(a.payload_json,'$.kind')='upgrade' AND json_extract(a.payload_json,'$.target')='training'
JOIN online_ledger l ON l.game_id=a.game_id AND l.source_id='logistics:'||a.request_id AND l.entry_type='headquarters_upgrade' AND l.amount_cents<0
WHERE m.type='training' AND m.target_level IS NOT NULL
 AND a.rowid=(SELECT a2.rowid FROM online_actions a2 JOIN online_ledger l2 ON l2.game_id=a2.game_id AND l2.source_id='logistics:'||a2.request_id AND l2.entry_type='headquarters_upgrade'
  WHERE a2.game_id=m.game_id AND json_extract(a2.payload_json,'$.kind')='upgrade' AND json_extract(a2.payload_json,'$.target')='training' ORDER BY l2.turn DESC,a2.rowid DESC LIMIT 1)
 AND NOT EXISTS (SELECT 1 FROM online_ledger refund WHERE refund.game_id=l.game_id AND refund.source_id=l.source_id AND refund.entry_type='training_removal_refund');
--> statement-breakpoint
UPDATE online_games SET cash_cents=cash_cents+(SELECT COALESCE(SUM(amount_cents),0) FROM training_removal_refunds r WHERE r.game_id=online_games.id),
 state_version=state_version+1,revision=revision+1
WHERE EXISTS (SELECT 1 FROM training_removal_refunds r WHERE r.game_id=online_games.id);
--> statement-breakpoint
INSERT INTO online_ledger(game_id,source_id,entry_type,turn,amount_cents)
SELECT r.game_id,r.source_id,'training_removal_refund',g.current_turn,r.amount_cents FROM training_removal_refunds r JOIN online_games g ON g.id=r.game_id;
--> statement-breakpoint
DROP TABLE training_removal_refunds;
--> statement-breakpoint
UPDATE online_facility_activities SET status='cancelled' WHERE kind='training' AND status='active';
--> statement-breakpoint
DELETE FROM online_reservations WHERE kind='training';
--> statement-breakpoint
UPDATE online_pending_orders SET status='cancelled' WHERE status='pending' AND
 (kind='squad_training' OR (kind='activity' AND json_extract(command_json,'$.type')='training') OR (kind='upgrade' AND target='training'));
--> statement-breakpoint
DELETE FROM online_hq_modules WHERE type='training';
