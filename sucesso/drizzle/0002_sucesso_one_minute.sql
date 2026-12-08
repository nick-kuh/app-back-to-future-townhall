UPDATE activities
SET phase = 'idle', remaining_seconds = 60, revision = revision + 1
WHERE id = 'd1' AND phase = 'run' AND ends_at IS NULL;
--> statement-breakpoint
UPDATE activities
SET remaining_seconds = 60, revision = revision + 1
WHERE phase = 'idle' AND remaining_seconds <> 60;
--> statement-breakpoint
UPDATE activities
SET remaining_seconds = MIN(60, MAX(1, remaining_seconds)), revision = revision + 1
WHERE phase = 'paused' AND remaining_seconds NOT BETWEEN 1 AND 60;
--> statement-breakpoint
UPDATE activities
SET ends_at = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) + 60000,
    revision = revision + 1
WHERE phase = 'run' AND ends_at > CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) + 60000;
