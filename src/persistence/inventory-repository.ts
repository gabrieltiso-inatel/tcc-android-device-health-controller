import type { DatabaseSync } from "node:sqlite";
import {
  type AppInventory,
  type AppInventorySnapshot,
  type FileInventory,
  type FileInventorySnapshot,
  type StorageSnapshot,
  type StorageSummary,
} from "../domain/inventory.js";

type StorageSnapshotRow = {
  device_id: string;
  total_bytes: number;
  used_bytes: number;
  available_bytes: number;
  captured_at: string;
  received_at: string;
};

type AppInventoryRow = {
  device_id: string;
  captured_at: string;
  received_at: string;
};

type InstalledAppRow = {
  application_id: string;
  name: string;
  can_remove: number;
  version_name: string;
  version_code: number;
  installed_at: string;
  updated_at: string;
};

type FileInventoryRow = {
  device_id: string;
  captured_at: string;
  received_at: string;
  sources_json: string;
};

type FileRow = {
  file_id: string;
  source_id: string;
  name: string;
  kind: "image" | "video" | "audio" | "document" | "other";
  mime_type: string | null;
  size_bytes: number;
  modified_at: string | null;
  display_path: string | null;
  can_remove: number;
  revision: string;
};

export class InventoryRepository {
  constructor(private readonly database: DatabaseSync) {}

  getStorageSnapshot(deviceId: string): StorageSnapshot | undefined {
    const row = this.database.prepare("SELECT * FROM device_storage WHERE device_id = ?")
      .get(deviceId) as StorageSnapshotRow | undefined;
    return row ? toStorageSnapshot(row) : undefined;
  }

  getAppInventorySnapshot(deviceId: string): AppInventorySnapshot | undefined {
    const inventoryRow = this.database.prepare("SELECT * FROM device_app_inventories WHERE device_id = ?")
      .get(deviceId) as AppInventoryRow | undefined;
    if (!inventoryRow) {
      return undefined;
    }
    const apps = this.database.prepare(`
      SELECT application_id, name, can_remove, version_name, version_code, installed_at, updated_at
      FROM device_apps WHERE device_id = ? ORDER BY name COLLATE NOCASE ASC
    `).all(deviceId) as InstalledAppRow[];
    return {
      capturedAt: inventoryRow.captured_at,
      receivedAt: inventoryRow.received_at,
      apps: apps.map(toInstalledApp),
    };
  }

  getFileInventorySnapshot(deviceId: string): FileInventorySnapshot | undefined {
    const inventoryRow = this.database.prepare("SELECT * FROM device_file_inventories WHERE device_id = ?")
      .get(deviceId) as FileInventoryRow | undefined;
    if (!inventoryRow) {
      return undefined;
    }
    const files = this.database.prepare(`
      SELECT file_id, source_id, name, kind, mime_type, size_bytes, modified_at, display_path, can_remove, revision
      FROM device_files WHERE device_id = ? ORDER BY size_bytes DESC, name COLLATE NOCASE ASC
    `).all(deviceId) as FileRow[];
    return {
      capturedAt: inventoryRow.captured_at,
      receivedAt: inventoryRow.received_at,
      sources: JSON.parse(inventoryRow.sources_json) as FileInventory["sources"],
      files: files.map(toFileItem),
    };
  }

  removeApplication(deviceId: string, applicationId: string): void {
    this.database.prepare("DELETE FROM device_apps WHERE device_id = ? AND application_id = ?")
      .run(deviceId, applicationId);
  }

  removeFile(deviceId: string, fileId: string): void {
    this.database.prepare("DELETE FROM device_files WHERE device_id = ? AND file_id = ?")
      .run(deviceId, fileId);
  }

  upsertStorageSnapshot(deviceId: string, summary: StorageSummary, receivedAt: string): void {
    this.database.prepare(`
      INSERT INTO device_storage (device_id, total_bytes, used_bytes, available_bytes, captured_at, received_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(device_id) DO UPDATE SET total_bytes = excluded.total_bytes,
      used_bytes = excluded.used_bytes, available_bytes = excluded.available_bytes,
      captured_at = excluded.captured_at, received_at = excluded.received_at
      WHERE excluded.captured_at >= device_storage.captured_at
    `).run(
      deviceId,
      summary.totalBytes,
      summary.usedBytes,
      summary.availableBytes,
      summary.capturedAt,
      receivedAt,
    );
  }

  upsertAppInventory(deviceId: string, inventory: AppInventory, receivedAt: string): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const current = this.database.prepare("SELECT captured_at FROM device_app_inventories WHERE device_id = ?")
        .get(deviceId) as { captured_at: string } | undefined;
      if (current && current.captured_at > inventory.capturedAt) {
        this.database.exec("ROLLBACK");
        return;
      }
      this.database.prepare("DELETE FROM device_apps WHERE device_id = ?").run(deviceId);
      const insertApp = this.database.prepare(`
        INSERT INTO device_apps (device_id, application_id, name, can_remove, version_name, version_code, installed_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const app of inventory.apps) {
        insertApp.run(
          deviceId,
          app.applicationId,
          app.name,
          Number(app.canRemove),
          app.versionName,
          app.versionCode,
          app.installedAt,
          app.updatedAt,
        );
      }
      this.database.prepare(`
        INSERT INTO device_app_inventories (device_id, captured_at, received_at)
        VALUES (?, ?, ?)
        ON CONFLICT(device_id) DO UPDATE SET captured_at = excluded.captured_at, received_at = excluded.received_at
      `).run(deviceId, inventory.capturedAt, receivedAt);
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  upsertFileInventory(deviceId: string, inventory: FileInventory, receivedAt: string): void {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const current = this.database.prepare("SELECT captured_at FROM device_file_inventories WHERE device_id = ?")
        .get(deviceId) as { captured_at: string } | undefined;
      if (current && current.captured_at > inventory.capturedAt) {
        this.database.exec("ROLLBACK");
        return;
      }
      this.database.prepare("DELETE FROM device_files WHERE device_id = ?").run(deviceId);
      const insertFile = this.database.prepare(`
        INSERT INTO device_files (device_id, file_id, source_id, name, kind, mime_type, size_bytes, modified_at, display_path, can_remove, revision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const file of inventory.files) {
        insertFile.run(deviceId, file.fileId, file.sourceId, file.name, file.kind, file.mimeType ?? null, file.sizeBytes, file.modifiedAt ?? null, file.displayPath ?? null, Number(file.canRemove), file.revision);
      }
      this.database.prepare(`
        INSERT INTO device_file_inventories (device_id, captured_at, received_at, sources_json)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(device_id) DO UPDATE SET captured_at = excluded.captured_at, received_at = excluded.received_at, sources_json = excluded.sources_json
      `).run(deviceId, inventory.capturedAt, receivedAt, JSON.stringify(inventory.sources));
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}

function toStorageSnapshot(row: StorageSnapshotRow): StorageSnapshot {
  return {
    totalBytes: row.total_bytes,
    usedBytes: row.used_bytes,
    availableBytes: row.available_bytes,
    capturedAt: row.captured_at,
    receivedAt: row.received_at,
  };
}

function toInstalledApp(row: InstalledAppRow): AppInventory["apps"][number] {
  return {
    applicationId: row.application_id,
    name: row.name,
    canRemove: Boolean(row.can_remove),
    versionName: row.version_name,
    versionCode: row.version_code,
    installedAt: row.installed_at,
    updatedAt: row.updated_at,
  };
}

function toFileItem(row: FileRow): FileInventory["files"][number] {
  return {
    fileId: row.file_id,
    sourceId: row.source_id,
    name: row.name,
    kind: row.kind,
    ...(row.mime_type ? { mimeType: row.mime_type } : {}),
    sizeBytes: row.size_bytes,
    ...(row.modified_at ? { modifiedAt: row.modified_at } : {}),
    ...(row.display_path ? { displayPath: row.display_path } : {}),
    canRemove: Boolean(row.can_remove),
    revision: row.revision,
  };
}
