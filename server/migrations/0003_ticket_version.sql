-- Which driving a ticket is for, now that two are taken at the same time. Only adds a column; tickets from before are for handling-6.
ALTER TABLE tickets ADD COLUMN version TEXT NOT NULL DEFAULT 'handling-6';
