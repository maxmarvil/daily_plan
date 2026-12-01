ALTER TABLE tasks ADD COLUMN notify_time TEXT;

CREATE TRIGGER IF NOT EXISTS tasks_validate_notify_time_insert
BEFORE INSERT ON tasks
WHEN NEW.notify_time IS NOT NULL
  AND (NEW.notify_time NOT GLOB '[0-2][0-9]:[0-5][0-9]'
    OR CAST(substr(NEW.notify_time, 1, 2) AS INTEGER) > 23)
BEGIN
  SELECT RAISE(ABORT, 'invalid notify_time');
END;

CREATE TRIGGER IF NOT EXISTS tasks_validate_notify_time_update
BEFORE UPDATE ON tasks
WHEN NEW.notify_time IS NOT NULL
  AND (NEW.notify_time NOT GLOB '[0-2][0-9]:[0-5][0-9]'
    OR CAST(substr(NEW.notify_time, 1, 2) AS INTEGER) > 23)
BEGIN
  SELECT RAISE(ABORT, 'invalid notify_time');
END;
