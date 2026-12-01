DROP TRIGGER IF EXISTS tasks_validate_notify_time_update;
DROP TRIGGER IF EXISTS tasks_validate_notify_time_insert;
ALTER TABLE tasks DROP COLUMN notify_time;
