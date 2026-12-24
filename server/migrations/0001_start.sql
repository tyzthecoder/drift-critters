CREATE TABLE records (
  id TEXT PRIMARY KEY, version TEXT NOT NULL, track TEXT NOT NULL,
  device TEXT, -- fingerprint of the browser's secret; empty for records from the first server
  nickname TEXT NOT NULL, driver TEXT NOT NULL, vehicle TEXT NOT NULL, mods TEXT NOT NULL DEFAULT '[]',
  time_ms INTEGER NOT NULL, lap_ms INTEGER NOT NULL, laps TEXT, rescues INTEGER NOT NULL, replay TEXT NOT NULL,
  source TEXT NOT NULL, -- race, import, or first-server
  created INTEGER NOT NULL
);
CREATE UNIQUE INDEX records_owner ON records (version, track, device);
CREATE INDEX records_board ON records (version, track, time_ms);
CREATE TABLE tickets (
  id TEXT PRIMARY KEY, device TEXT NOT NULL, nickname TEXT NOT NULL, track TEXT NOT NULL,
  driver TEXT NOT NULL, vehicle TEXT NOT NULL, mods TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX tickets_created ON tickets (created);
