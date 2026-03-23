import { sql } from 'drizzle-orm'
import type { DatabaseAdapter } from './adapters/index.ts'
import type { SQLiteAdapter } from './adapters/sqlite.ts'
import type { RecallConfig } from './config.ts'

function isSQLiteAdapter(adapter: DatabaseAdapter): adapter is SQLiteAdapter {
  return 'raw' in adapter
}

const SQLITE_DDL = /* sql */ `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  project TEXT,
  repo TEXT,
  git_branch TEXT,
  session_goal TEXT,
  domain_focus TEXT NOT NULL DEFAULT '[]',
  summary TEXT,
  prompt_count INTEGER NOT NULL DEFAULT 0,
  memories_saved INTEGER NOT NULL DEFAULT 0,
  files_touched TEXT NOT NULL DEFAULT '[]',
  started_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  ended_at INTEGER
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('decision','discovery','bugfix','feature','change','refactor')),
  domain TEXT NOT NULL DEFAULT '[]',
  title TEXT NOT NULL,
  subtitle TEXT,
  narrative TEXT NOT NULL,
  facts TEXT NOT NULL DEFAULT '[]',
  project TEXT,
  repo TEXT,
  files TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  git_branch TEXT,
  confidence INTEGER NOT NULL DEFAULT 2,
  linked_memories TEXT NOT NULL DEFAULT '[]',
  session_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS pending_review (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  type TEXT CHECK(type IN ('decision','discovery','bugfix','feature','change','refactor')),
  domain TEXT NOT NULL DEFAULT '[]',
  title TEXT NOT NULL,
  subtitle TEXT,
  narrative TEXT NOT NULL,
  facts TEXT NOT NULL DEFAULT '[]',
  project TEXT,
  repo TEXT,
  files TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  git_branch TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS memory_files (
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  repo TEXT,
  PRIMARY KEY (memory_id, file_path)
);
`

const SQLITE_INDEXES = /* sql */ `
CREATE INDEX IF NOT EXISTS idx_memory_files_file_path ON memory_files(file_path);
CREATE INDEX IF NOT EXISTS idx_memory_files_repo_file_path ON memory_files(repo, file_path);
CREATE INDEX IF NOT EXISTS idx_memories_project ON memories(project);
CREATE INDEX IF NOT EXISTS idx_memories_repo ON memories(repo);
CREATE INDEX IF NOT EXISTS idx_memories_git_branch ON memories(git_branch);
CREATE INDEX IF NOT EXISTS idx_memories_deleted_at ON memories(deleted_at);
`

const SQLITE_FTS = /* sql */ `
CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
  title, subtitle, narrative, tags,
  content='memories',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
  INSERT INTO memories_fts(rowid, title, subtitle, narrative, tags)
  VALUES (new.rowid, new.title, new.subtitle, new.narrative, new.tags);
END;

CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, title, subtitle, narrative, tags)
  VALUES('delete', old.rowid, old.title, old.subtitle, old.narrative, old.tags);
  INSERT INTO memories_fts(rowid, title, subtitle, narrative, tags)
  VALUES (new.rowid, new.title, new.subtitle, new.narrative, new.tags);
END;

CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
  INSERT INTO memories_fts(memories_fts, rowid, title, subtitle, narrative, tags)
  VALUES('delete', old.rowid, old.title, old.subtitle, old.narrative, old.tags);
END;
`

const POSTGRES_DDL = /* sql */ `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  project TEXT,
  repo TEXT,
  git_branch TEXT,
  session_goal TEXT,
  domain_focus JSONB NOT NULL DEFAULT '[]',
  summary TEXT,
  prompt_count INTEGER NOT NULL DEFAULT 0,
  memories_saved INTEGER NOT NULL DEFAULT 0,
  files_touched JSONB NOT NULL DEFAULT '[]',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('decision','discovery','bugfix','feature','change','refactor')),
  domain JSONB NOT NULL DEFAULT '[]',
  title TEXT NOT NULL,
  subtitle TEXT,
  narrative TEXT NOT NULL,
  facts JSONB NOT NULL DEFAULT '[]',
  project TEXT,
  repo TEXT,
  files JSONB NOT NULL DEFAULT '[]',
  tags JSONB NOT NULL DEFAULT '[]',
  git_branch TEXT,
  confidence INTEGER NOT NULL DEFAULT 2,
  linked_memories JSONB NOT NULL DEFAULT '[]',
  session_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS pending_review (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  type TEXT CHECK(type IN ('decision','discovery','bugfix','feature','change','refactor')),
  domain JSONB NOT NULL DEFAULT '[]',
  title TEXT NOT NULL,
  subtitle TEXT,
  narrative TEXT NOT NULL,
  facts JSONB NOT NULL DEFAULT '[]',
  project TEXT,
  repo TEXT,
  files JSONB NOT NULL DEFAULT '[]',
  tags JSONB NOT NULL DEFAULT '[]',
  git_branch TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memory_files (
  memory_id TEXT NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  repo TEXT,
  PRIMARY KEY (memory_id, file_path)
);
`

const POSTGRES_INDEXES = /* sql */ `
CREATE INDEX IF NOT EXISTS idx_memory_files_file_path ON memory_files(file_path);
CREATE INDEX IF NOT EXISTS idx_memory_files_repo_file_path ON memory_files(repo, file_path);
CREATE INDEX IF NOT EXISTS idx_memories_project ON memories(project);
CREATE INDEX IF NOT EXISTS idx_memories_repo ON memories(repo);
CREATE INDEX IF NOT EXISTS idx_memories_git_branch ON memories(git_branch);
CREATE INDEX IF NOT EXISTS idx_memories_deleted_at ON memories(deleted_at);
`

export async function initDatabase(
  adapter: DatabaseAdapter,
  _config: RecallConfig,
): Promise<void> {
  if (isSQLiteAdapter(adapter)) {
    // Execute multi-statement DDL via raw bun:sqlite for CREATE VIRTUAL TABLE and triggers
    // (Drizzle doesn't support multi-statement exec for these DDL statements)
    adapter.raw.exec(SQLITE_DDL)
    adapter.raw.exec(SQLITE_INDEXES)
    adapter.raw.exec(SQLITE_FTS)
  } else {
    // Postgres: split on statement boundaries and run sequentially
    const statements = POSTGRES_DDL.split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    for (const stmt of statements) {
      await adapter.db.execute(sql.raw(stmt))
    }

    const idxStatements = POSTGRES_INDEXES.split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    for (const stmt of idxStatements) {
      await adapter.db.execute(sql.raw(stmt))
    }
  }
}
