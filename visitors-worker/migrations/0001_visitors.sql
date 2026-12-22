-- Reuse one fixed-size slot per minute. No secondary indexes or unbounded log.
CREATE TABLE minutes (
  slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 0 AND 29),
  minute INTEGER NOT NULL,
  events TEXT NOT NULL CHECK (json_array_length(events) <= 12),
  overflow INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  day INTEGER NOT NULL,
  used INTEGER NOT NULL
);
