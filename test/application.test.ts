import assert from "node:assert/strict";
import test from "node:test";
import { createControllerDependencies } from "../src/dependencies.js";

const telemetry = {
  deviceName: "Pixel",
  manufacturer: "Google",
  model: "Pixel 8",
  androidVersion: "14",
  apiLevel: 34,
  agentVersion: "0.1.0",
  capabilities: ["collectTelemetry" as const, "collectStorageSummary" as const, "collectAppInventory" as const, "removeApplication" as const],
  batteryPercentage: 80,
  isCharging: false,
  capturedAt: "2026-09-19T11:59:00.000Z",
};

const notesAndCalendarInventory = {
  capturedAt: "2026-09-19T12:00:00.000Z",
  apps: [
    {
      applicationId: "com.example.notes",
      name: "Notes",
      canRemove: true,
      versionName: "2.1",
      versionCode: 21,
      installedAt: "2026-09-01T12:00:00.000Z",
      updatedAt: "2026-09-10T12:00:00.000Z",
    },
    {
      applicationId: "com.example.calendar",
      name: "Calendar",
      canRemove: true,
      versionName: "1.0",
      versionCode: 10,
      installedAt: "2026-09-01T12:00:00.000Z",
      updatedAt: "2026-09-10T12:00:00.000Z",
    },
  ],
};

test("stores telemetry and completes a controller action", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  const action = dependencies.actionService.createAction("device-1", "collectTelemetry", "controller");

  assert.equal(action?.id, "action-1");
  assert.equal(action?.origin, "controller");
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 1);

  const completedAction = dependencies.actionService.completeAction("action-1", true, "Telemetry sent");

  assert.equal(completedAction?.status, "completed");
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 0);
  dependencies.close();
});

test("stores an action target as an opaque application identifier", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  const action = dependencies.actionService.createAction("device-1", "removeApplication", "controller", {
    applicationId: "application.notes",
  });

  assert.deepEqual(action?.payload, { applicationId: "application.notes" });
  assert.deepEqual(dependencies.actionService.getPendingActions("device-1")[0]?.payload, { applicationId: "application.notes" });
  dependencies.close();
});

test("keeps an action awaiting approval until it receives a final result", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "removeApplication", "controller", { applicationId: "application.notes" });

  const awaitingApproval = dependencies.actionService.completeAction(
    "action-1",
    false,
    "Application removal requires approval",
    "approval_required",
    undefined,
    "awaiting_approval",
  );

  assert.equal(awaitingApproval?.status, "awaiting_approval");
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 0);

  const completed = dependencies.actionService.completeAction(
    "action-1",
    true,
    "Application removed",
    "application_removed",
    undefined,
    "completed",
  );
  assert.equal(completed?.status, "completed");
  dependencies.close();
});

test("accepts a repeated final result without changing the recorded outcome", () => {
  const timestamps = ["2026-09-19T12:00:00.000Z", "2026-09-19T12:00:10.000Z", "2026-09-19T12:00:20.000Z"];
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => timestamps.shift() ?? "2026-09-19T12:00:20.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "removeApplication", "controller", { applicationId: "application.notes" });
  const completed = dependencies.actionService.completeAction("action-1", true, "Application removed", "application_removed", undefined, "completed");

  const repeated = dependencies.actionService.completeAction("action-1", true, "Application was already absent", "already_absent", undefined, "completed");

  assert.deepEqual(repeated, completed);
  assert.equal(dependencies.actionRepository.getAction("action-1")?.resultCode, "application_removed");
  dependencies.close();
});

test("rejects a different result for a finalized action", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "removeApplication", "controller", { applicationId: "application.notes" });
  dependencies.actionService.completeAction("action-1", false, "Application removal cancelled", "approval_declined", undefined, "cancelled");

  const conflicting = dependencies.actionService.completeAction("action-1", true, "Application removed", "application_removed", undefined, "completed");

  assert.equal(conflicting, undefined);
  assert.equal(dependencies.actionRepository.getAction("action-1")?.status, "cancelled");
  dependencies.close();
});

test("removes the application from the inventory when its removal completes", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.deviceService.receiveAppInventory("device-1", notesAndCalendarInventory);
  dependencies.actionService.createAction("device-1", "removeApplication", "controller", { applicationId: "com.example.notes" });

  dependencies.actionService.completeAction("action-1", true, "Application removed", "application_removed", undefined, "completed");

  assert.deepEqual(
    dependencies.inventoryRepository.getAppInventorySnapshot("device-1")?.apps.map((app) => app.applicationId),
    ["com.example.calendar"],
  );
  dependencies.close();
});

test("keeps the application in the inventory when its removal is cancelled", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.deviceService.receiveAppInventory("device-1", notesAndCalendarInventory);
  dependencies.actionService.createAction("device-1", "removeApplication", "controller", { applicationId: "com.example.notes" });

  dependencies.actionService.completeAction("action-1", false, "Application removal cancelled", "approval_declined", undefined, "cancelled");

  assert.deepEqual(
    dependencies.inventoryRepository.getAppInventorySnapshot("device-1")?.apps.map((app) => app.applicationId),
    ["com.example.calendar", "com.example.notes"],
  );
  dependencies.close();
});

test("pairs a device once and authenticates its token", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
    createPairingCodeValue: () => "123456",
    createToken: () => "device-token",
  });

  const pairingCode = dependencies.pairingService.createPairingCode();
  const credential = dependencies.pairingService.pairDevice(pairingCode.code, "device-1", "Pixel");

  assert.equal(credential?.token, "device-token");
  assert.equal(dependencies.pairingService.authenticateDevice("device-1", "device-token"), true);
  assert.equal(dependencies.pairingService.authenticateDevice("device-1", "wrong-token"), false);
  assert.equal(dependencies.pairingService.pairDevice(pairingCode.code, "device-2", "Tablet"), undefined);
  dependencies.close();
});

test("records device contact without replacing telemetry", () => {
  const timestamps = ["2026-09-19T12:00:00.000Z", "2026-09-19T12:00:30.000Z"];
  const dependencies = createControllerDependencies({ databasePath: ":memory:", now: () => timestamps.shift() ?? "2026-09-19T12:00:30.000Z" });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  dependencies.deviceService.recordDeviceContact("device-1");

  assert.equal(dependencies.deviceRepository.getDevice("device-1")?.lastSeenAt, "2026-09-19T12:00:30.000Z");
  assert.equal(dependencies.deviceRepository.getDevice("device-1")?.capturedAt, telemetry.capturedAt);
  dependencies.close();
});

test("stores the latest storage snapshot and refreshes device contact", () => {
  const timestamps = ["2026-09-19T12:00:00.000Z", "2026-09-19T12:00:30.000Z"];
  const dependencies = createControllerDependencies({ databasePath: ":memory:", now: () => timestamps.shift() ?? "2026-09-19T12:00:30.000Z" });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  const snapshot = dependencies.deviceService.receiveStorageSummary("device-1", {
    totalBytes: 100,
    usedBytes: 60,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:29.000Z",
  });

  assert.deepEqual(snapshot, {
    totalBytes: 100,
    usedBytes: 60,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:29.000Z",
    receivedAt: "2026-09-19T12:00:30.000Z",
  });
  assert.deepEqual(dependencies.inventoryRepository.getStorageSnapshot("device-1"), snapshot);
  assert.equal(dependencies.deviceRepository.getDevice("device-1")?.lastSeenAt, "2026-09-19T12:00:30.000Z");
  dependencies.close();
});

test("does not replace a newer storage snapshot with a delayed result", () => {
  const dependencies = createControllerDependencies({ databasePath: ":memory:", now: () => "2026-09-19T12:01:00.000Z" });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  const latest = dependencies.deviceService.receiveStorageSummary("device-1", {
    totalBytes: 100,
    usedBytes: 70,
    availableBytes: 30,
    capturedAt: "2026-09-19T12:01:00.000Z",
  });

  const delayed = dependencies.deviceService.receiveStorageSummary("device-1", {
    totalBytes: 100,
    usedBytes: 60,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:00.000Z",
  });

  assert.deepEqual(delayed, latest);
  assert.deepEqual(dependencies.inventoryRepository.getStorageSnapshot("device-1"), latest);
  dependencies.close();
});

test("rejects an inconsistent storage summary", () => {
  const dependencies = createControllerDependencies({ databasePath: ":memory:" });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  assert.throws(() => dependencies.deviceService.receiveStorageSummary("device-1", {
    totalBytes: 100,
    usedBytes: 80,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:00.000Z",
  }), /inconsistent/);
  dependencies.close();
});

test("retries action delivery and expires it after the attempt limit", () => {
  let currentTime = "2026-09-19T12:00:00.000Z";
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => currentTime,
    createIdentifier: () => "action-1",
    createPairingCodeValue: () => "123456",
    createToken: () => "device-token",
    deliveryTimeoutMilliseconds: 60_000,
    maximumDeliveryAttempts: 2,
  });
  dependencies.deviceService.receiveTelemetry("device-1", { ...telemetry, capturedAt: currentTime });
  dependencies.actionService.createAction("device-1", "collectTelemetry", "controller");

  assert.equal(dependencies.actionService.getPendingActions("device-1")[0]?.attemptCount, 1);

  currentTime = "2026-09-19T12:00:30.000Z";
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 0);

  currentTime = "2026-09-19T12:01:01.000Z";
  assert.equal(dependencies.actionService.getPendingActions("device-1")[0]?.attemptCount, 2);

  currentTime = "2026-09-19T12:02:02.000Z";
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 0);
  assert.equal(dependencies.actionService.getActionHistory("device-1")[0]?.status, "expired");
  dependencies.close();
});

test("stores a safe action error code", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "collectTelemetry", "controller");

  const action = dependencies.actionService.completeAction("action-1", false, "Action execution failed", "execution_failed");

  assert.equal(action?.status, "failed");
  assert.equal(action?.resultCode, "execution_failed");
  assert.equal(action?.resultMessage, "Action execution failed");
  dependencies.close();
});

test("stores a structured action result", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "collectStorageSummary", "controller");

  const action = dependencies.actionService.completeAction(
    "action-1",
    true,
    "Storage summary collected",
    undefined,
    { totalBytes: 100, usedBytes: 60, availableBytes: 40, capturedAt: "2026-09-19T12:00:00.000Z" },
  );

  assert.deepEqual(action?.result, {
    totalBytes: 100,
    usedBytes: 60,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:00.000Z",
  });
  assert.deepEqual(dependencies.actionService.getActionHistory("device-1")[0]?.result, action?.result);
  assert.deepEqual(dependencies.inventoryRepository.getStorageSnapshot("device-1"), {
    totalBytes: 100,
    usedBytes: 60,
    availableBytes: 40,
    capturedAt: "2026-09-19T12:00:00.000Z",
    receivedAt: "2026-09-19T12:00:00.000Z",
  });
  dependencies.close();
});

test("stores an app inventory result", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  dependencies.actionService.createAction("device-1", "collectAppInventory", "controller");
  const inventory = {
    capturedAt: "2026-09-19T12:00:00.000Z",
    apps: [{
      applicationId: "com.example.notes",
      name: "Notes",
      canRemove: true,
      versionName: "2.1",
      versionCode: 21,
      installedAt: "2026-09-01T12:00:00.000Z",
      updatedAt: "2026-09-10T12:00:00.000Z",
    }],
  };

  const action = dependencies.actionService.completeAction("action-1", true, "App inventory collected", undefined, inventory);

  assert.deepEqual(action?.result, inventory);
  assert.deepEqual(dependencies.actionService.getActionHistory("device-1")[0]?.result, inventory);
  dependencies.close();
});

test("stores the current app inventory atomically", () => {
  const dependencies = createControllerDependencies({ databasePath: ":memory:", now: () => "2026-09-19T12:00:00.000Z" });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);
  const inventory = {
    capturedAt: "2026-09-19T12:00:00.000Z",
    apps: [{
      applicationId: "com.example.notes",
      name: "Notes",
      canRemove: true,
      versionName: "2.1",
      versionCode: 21,
      installedAt: "2026-09-01T12:00:00.000Z",
      updatedAt: "2026-09-10T12:00:00.000Z",
    }],
  };

  const snapshot = dependencies.deviceService.receiveAppInventory("device-1", inventory);

  assert.deepEqual(snapshot.apps, inventory.apps);
  assert.deepEqual(dependencies.inventoryRepository.getAppInventorySnapshot("device-1"), snapshot);
  dependencies.close();
});

test("rejects an action that the device does not support", () => {
  const dependencies = createControllerDependencies({ databasePath: ":memory:" });
  dependencies.deviceService.receiveTelemetry("device-1", { ...telemetry, capabilities: [] });

  assert.equal(dependencies.actionService.createAction("device-1", "collectTelemetry", "controller"), undefined);
  dependencies.close();
});

test("device actions are recorded without entering the delivery queue", () => {
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => "2026-09-19T12:00:00.000Z",
    createIdentifier: () => "action-1",
  });
  dependencies.deviceService.receiveTelemetry("device-1", telemetry);

  const action = dependencies.actionService.createAction("device-1", "collectStorageSummary", "device");

  assert.equal(action?.origin, "device");
  assert.equal(action?.status, "delivered");
  assert.equal(dependencies.actionService.getPendingActions("device-1").length, 0);
  assert.equal(dependencies.actionService.getActionHistory("device-1")[0]?.origin, "device");
  dependencies.close();
});


test("accepts a pairing code at its deadline and rejects it after expiration", (context) => {
  let currentTime = "2026-09-19T12:00:00.000Z";
  let code = 100_000;
  const dependencies = createControllerDependencies({
    databasePath: ":memory:",
    now: () => currentTime,
    createPairingCodeValue: () => String(code++),
  });
  context.after(() => dependencies.close());
  const first = dependencies.pairingService.createPairingCode();
  const second = dependencies.pairingService.createPairingCode();

  currentTime = first.expiresAt;
  assert.ok(dependencies.pairingService.pairDevice(first.code, "first", "Phone"));
  currentTime = "2026-09-19T12:05:00.001Z";
  assert.equal(dependencies.pairingService.pairDevice(second.code, "second", "Phone"), undefined);
});

test("rejects inconsistent inventories without replacing snapshots or refreshing contact", (context) => {
  let currentTime = "2026-09-19T12:00:00.000Z";
  const dependencies = createControllerDependencies({ databasePath: ":memory:", now: () => currentTime });
  context.after(() => dependencies.close());
  dependencies.deviceService.receiveTelemetry("device", telemetry);
  const snapshot = dependencies.deviceService.receiveAppInventory("device", notesAndCalendarInventory);
  currentTime = "2026-09-19T12:01:00.000Z";

  assert.throws(() => dependencies.deviceService.receiveAppInventory("device", {
    capturedAt: currentTime,
    apps: [notesAndCalendarInventory.apps[0], notesAndCalendarInventory.apps[0]],
  }), /inconsistent/);
  assert.throws(() => dependencies.deviceService.receiveFileInventory("device", {
    capturedAt: currentTime,
    sources: [],
    files: [{ fileId: "file", sourceId: "missing", name: "Notes.txt", kind: "document", sizeBytes: 1, revision: "revision", canRemove: true }],
  }), /inconsistent/);
  assert.deepEqual(dependencies.inventoryRepository.getAppInventorySnapshot("device"), snapshot);
  assert.equal(dependencies.inventoryRepository.getFileInventorySnapshot("device"), undefined);
  assert.equal(dependencies.deviceRepository.getDevice("device")?.lastSeenAt, "2026-09-19T12:00:00.000Z");
});
