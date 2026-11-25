import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openDatabase(databasePath: string): DatabaseSync {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }
  const database = new DatabaseSync(databasePath);
  database.exec(`
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY, device_name TEXT NOT NULL, battery_percentage INTEGER NOT NULL,
        is_charging INTEGER NOT NULL, captured_at TEXT NOT NULL, last_seen_at TEXT NOT NULL,
        manufacturer TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '',
        android_version TEXT NOT NULL DEFAULT '', api_level INTEGER NOT NULL DEFAULT 0,
        agent_version TEXT NOT NULL DEFAULT '', capabilities_json TEXT NOT NULL DEFAULT '[]'
      );
      CREATE TABLE IF NOT EXISTS actions (
        id TEXT PRIMARY KEY, device_id TEXT NOT NULL, type TEXT NOT NULL,
        origin TEXT NOT NULL, status TEXT NOT NULL,
        requested_at TEXT NOT NULL, delivered_at TEXT, completed_at TEXT, result_code TEXT, result_message TEXT,
        result_json TEXT, payload_json TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(device_id) REFERENCES devices(id)
      );
      CREATE TABLE IF NOT EXISTS pairing_codes (
        code TEXT PRIMARY KEY, expires_at TEXT NOT NULL, used_at TEXT
      );
      CREATE TABLE IF NOT EXISTS device_credentials (
        device_id TEXT PRIMARY KEY, device_name TEXT NOT NULL, token_hash TEXT NOT NULL,
        paired_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS device_storage (
        device_id TEXT PRIMARY KEY, total_bytes INTEGER NOT NULL, used_bytes INTEGER NOT NULL,
        available_bytes INTEGER NOT NULL, captured_at TEXT NOT NULL, received_at TEXT NOT NULL,
        FOREIGN KEY(device_id) REFERENCES devices(id)
      );
      CREATE TABLE IF NOT EXISTS device_app_inventories (
        device_id TEXT PRIMARY KEY, captured_at TEXT NOT NULL, received_at TEXT NOT NULL,
        FOREIGN KEY(device_id) REFERENCES devices(id)
      );
      CREATE TABLE IF NOT EXISTS device_apps (
        device_id TEXT NOT NULL, application_id TEXT NOT NULL, name TEXT NOT NULL, can_remove INTEGER NOT NULL,
        version_name TEXT NOT NULL, version_code INTEGER NOT NULL,
        installed_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        PRIMARY KEY (device_id, application_id),
        FOREIGN KEY(device_id) REFERENCES devices(id)
      );
      CREATE TABLE IF NOT EXISTS device_file_inventories (
        device_id TEXT PRIMARY KEY, captured_at TEXT NOT NULL, received_at TEXT NOT NULL, sources_json TEXT NOT NULL DEFAULT '[]',
        FOREIGN KEY(device_id) REFERENCES devices(id)
      );
      CREATE TABLE IF NOT EXISTS device_files (
        device_id TEXT NOT NULL, file_id TEXT NOT NULL, source_id TEXT NOT NULL, name TEXT NOT NULL,
        kind TEXT NOT NULL, mime_type TEXT, size_bytes INTEGER NOT NULL, modified_at TEXT,
        display_path TEXT, can_remove INTEGER NOT NULL, revision TEXT NOT NULL,
        PRIMARY KEY (device_id, file_id), FOREIGN KEY(device_id) REFERENCES devices(id)
      );
    `);
  const fileInventoryColumns = database.prepare("PRAGMA table_info(device_file_inventories)").all() as Array<{ name: string }>;
  if (!fileInventoryColumns.some((column) => column.name === "sources_json")) {
    database.exec("ALTER TABLE device_file_inventories ADD COLUMN sources_json TEXT NOT NULL DEFAULT '[]'");
  }
  const actionColumns = database.prepare("PRAGMA table_info(actions)").all() as Array<{ name: string }>;
  if (!actionColumns.some((column) => column.name === "payload_json")) {
    database.exec("ALTER TABLE actions ADD COLUMN payload_json TEXT");
  }
  const appColumns = database.prepare("PRAGMA table_info(device_apps)").all() as Array<{ name: string }>;
  if (appColumns.some((column) => column.name === "package_name") || !appColumns.some((column) => column.name === "can_remove")) {
    const applicationColumn = appColumns.some((column) => column.name === "package_name") ? "package_name" : "application_id";
    const removableColumn = appColumns.some((column) => column.name === "can_remove") ? "can_remove" : "1";
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec("ALTER TABLE device_apps RENAME TO device_apps_legacy");
      database.exec(`
          CREATE TABLE device_apps (
            device_id TEXT NOT NULL, application_id TEXT NOT NULL, name TEXT NOT NULL, can_remove INTEGER NOT NULL,
            version_name TEXT NOT NULL, version_code INTEGER NOT NULL,
            installed_at TEXT NOT NULL, updated_at TEXT NOT NULL,
            PRIMARY KEY (device_id, application_id),
            FOREIGN KEY(device_id) REFERENCES devices(id)
          )
        `);
      database.exec(`
          INSERT INTO device_apps (device_id, application_id, name, can_remove, version_name, version_code, installed_at, updated_at)
          SELECT device_id, ${applicationColumn}, name, ${removableColumn}, version_name, version_code, installed_at, updated_at
          FROM device_apps_legacy
        `);
      database.exec("DROP TABLE device_apps_legacy");
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
  return database;
}
