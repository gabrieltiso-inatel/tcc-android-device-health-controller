import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { createControllerDependencies } from "../src/dependencies.js";

const capturedAt = "2026-09-19T12:00:00.000Z";
const telemetry = {
  deviceName: "Phone",
  manufacturer: "Google",
  model: "Pixel",
  androidVersion: "14",
  apiLevel: 34,
  agentVersion: "0.1.0",
  capabilities: [],
  batteryPercentage: 80,
  isCharging: false,
  capturedAt,
};

const app = {
  applicationId: "notes",
  name: "Notes",
  canRemove: true,
  versionName: "1.0",
  versionCode: 1,
  installedAt: capturedAt,
  updatedAt: capturedAt,
};

test("opens legacy inventories and actions without changing stored snapshots", (context) => {
  const directory = mkdtempSync(join(tmpdir(), "controller-legacy-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const databasePath = join(directory, "controller.db");
  const legacy = new DatabaseSync(databasePath);
  legacy.exec(`
    CREATE TABLE devices (
      id TEXT PRIMARY KEY, device_name TEXT NOT NULL, battery_percentage INTEGER NOT NULL,
      is_charging INTEGER NOT NULL, captured_at TEXT NOT NULL, last_seen_at TEXT NOT NULL,
      manufacturer TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '',
      android_version TEXT NOT NULL DEFAULT '', api_level INTEGER NOT NULL DEFAULT 0,
      agent_version TEXT NOT NULL DEFAULT '', capabilities_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE device_apps (
      device_id TEXT NOT NULL, package_name TEXT NOT NULL, name TEXT NOT NULL,
      version_name TEXT NOT NULL, version_code INTEGER NOT NULL,
      installed_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY (device_id, package_name)
    );
    CREATE TABLE device_file_inventories (
      device_id TEXT PRIMARY KEY, captured_at TEXT NOT NULL, received_at TEXT NOT NULL
    );
    CREATE TABLE actions (
      id TEXT PRIMARY KEY, device_id TEXT NOT NULL, type TEXT NOT NULL,
      origin TEXT NOT NULL, status TEXT NOT NULL, requested_at TEXT NOT NULL,
      delivered_at TEXT, completed_at TEXT, result_code TEXT, result_message TEXT,
      result_json TEXT, attempt_count INTEGER NOT NULL DEFAULT 0
    );
  `);
  legacy.prepare("INSERT INTO devices (id, device_name, battery_percentage, is_charging, captured_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run("device", "Phone", 80, 0, capturedAt, capturedAt);
  legacy.prepare("INSERT INTO device_apps VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("device", "notes", "Notes", "1.0", 1, capturedAt, capturedAt);
  legacy.prepare("INSERT INTO device_file_inventories VALUES (?, ?, ?)")
    .run("device", capturedAt, capturedAt);
  legacy.prepare("INSERT INTO actions (id, device_id, type, origin, status, requested_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run("action", "device", "collectTelemetry", "controller", "pending", capturedAt);
  legacy.close();

  const dependencies = createControllerDependencies({ databasePath: databasePath, now: () => capturedAt });
  context.after(() => dependencies.close());
  const inspection = new DatabaseSync(databasePath);
  context.after(() => inspection.close());
  dependencies.deviceService.receiveTelemetry("device", telemetry);
  inspection.prepare("INSERT INTO device_app_inventories VALUES (?, ?, ?)")
    .run("device", capturedAt, capturedAt);

  assert.deepEqual(dependencies.inventoryRepository.getAppInventorySnapshot("device"), {
    capturedAt,
    receivedAt: capturedAt,
    apps: [app],
  });
  assert.deepEqual(dependencies.inventoryRepository.getFileInventorySnapshot("device"), {
    capturedAt,
    receivedAt: capturedAt,
    sources: [],
    files: [],
  });
  assert.equal(dependencies.actionRepository.getAction("action")?.payload, undefined);
  assert.equal(dependencies.actionService.getPendingActions("device")[0]?.attemptCount, 1);
});

test("rolls back a failed inventory replacement and permits another write", (context) => {
  const directory = mkdtempSync(join(tmpdir(), "controller-rollback-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const databasePath = join(directory, "controller.db");
  const dependencies = createControllerDependencies({ databasePath: databasePath, now: () => capturedAt });
  context.after(() => dependencies.close());
  const inspection = new DatabaseSync(databasePath);
  context.after(() => inspection.close());
  dependencies.deviceService.receiveTelemetry("device", telemetry);
  const snapshot = dependencies.deviceService.receiveAppInventory("device", { capturedAt, apps: [app] });
  inspection.exec(`
    CREATE TRIGGER reject_app BEFORE INSERT ON device_apps
    WHEN NEW.application_id = 'rejected'
    BEGIN SELECT RAISE(ABORT, 'rejected app'); END;
  `);

  assert.throws(() => dependencies.deviceService.receiveAppInventory("device", {
    capturedAt: "2026-09-19T12:01:00.000Z",
    apps: [{ ...app, applicationId: "rejected" }],
  }), /rejected app/);
  assert.deepEqual(dependencies.inventoryRepository.getAppInventorySnapshot("device"), snapshot);
  assert.equal(dependencies.deviceService.receiveAppInventory("device", {
    capturedAt,
    apps: [],
  }).apps.length, 0);
});

test("rolls back pairing code consumption when credential persistence fails", (context) => {
  const directory = mkdtempSync(join(tmpdir(), "controller-pairing-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const databasePath = join(directory, "controller.db");
  const dependencies = createControllerDependencies({ databasePath: databasePath, now: () => capturedAt });
  context.after(() => dependencies.close());
  const inspection = new DatabaseSync(databasePath);
  context.after(() => inspection.close());
  const pairing = dependencies.pairingService.createPairingCode();
  inspection.exec(`
    CREATE TRIGGER reject_credential BEFORE INSERT ON device_credentials
    BEGIN SELECT RAISE(ABORT, 'rejected credential'); END;
  `);

  assert.throws(() => dependencies.pairingService.pairDevice(pairing.code, "device", "Phone"), /rejected credential/);
  inspection.exec("DROP TRIGGER reject_credential");
  const credential = dependencies.pairingService.pairDevice(pairing.code, "device", "Phone");
  assert.ok(credential);
  assert.equal(dependencies.pairingService.authenticateDevice("device", credential.token), true);
  assert.equal(dependencies.pairingService.pairDevice(pairing.code, "another-device", "Phone"), undefined);
});
