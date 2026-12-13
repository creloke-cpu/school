CREATE TABLE push_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE push_delivery_queue (
  id BIGSERIAL PRIMARY KEY,
  subscription_id BIGINT NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  notification_id INTEGER NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  booking_starts_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subscription_id, notification_id)
);

CREATE INDEX push_delivery_due_idx ON push_delivery_queue (next_attempt_at);

CREATE TABLE lesson_reminders (
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hours_before INTEGER NOT NULL CHECK (hours_before IN (1, 24)),
  PRIMARY KEY (booking_id, starts_at, user_id, hours_before)
);

CREATE FUNCTION queue_notification_push() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.title IN ('Payment required for your lesson', 'New student booking request',
                   'Payment reference submitted', 'Payment approved', 'Instructor assigned',
                   'Lesson booking update', 'Lesson reminder')
     OR NEW.title LIKE 'Message from %' THEN
    INSERT INTO push_delivery_queue (subscription_id, notification_id)
    SELECT ps.id, NEW.id
    FROM push_subscriptions ps JOIN sessions s ON s.id=ps.session_id
    JOIN users u ON u.id=ps.user_id
    WHERE ps.user_id=NEW.user_id AND s.expires_at > NOW() AND u.active=true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER notification_push_after_insert
AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION queue_notification_push();
