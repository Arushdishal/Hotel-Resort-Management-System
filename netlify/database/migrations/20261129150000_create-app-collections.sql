-- Stores each application collection (users, sessions, rooms, bookings,
-- invoices, messages) as a JSON array, matching the records the backend
-- previously kept in data/<collection>.json.
CREATE TABLE app_collections (
  name TEXT PRIMARY KEY,
  records JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT app_collections_records_is_array CHECK (jsonb_typeof(records) = 'array')
);

INSERT INTO app_collections (name) VALUES
  ('users'),
  ('sessions'),
  ('rooms'),
  ('bookings'),
  ('invoices'),
  ('messages');
