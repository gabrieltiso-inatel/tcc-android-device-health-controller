import assert from "node:assert/strict";
import test from "node:test";
import { createControllerDependencies } from "../src/dependencies.js";
import { createControllerServer } from "../src/server.js";

test("reads only the authenticated device snapshots without creating actions or refreshing contact", async () => {
  const dependencies = createControllerDependencies({ databasePath: ":memory:" });
  const server = createControllerServer(dependencies);
  try {
    const credential = dependencies.pairingService.pairDevice(dependencies.pairingService.createPairingCode().code, "device-1", "Phone");
    assert.ok(credential);
    const other = dependencies.pairingService.pairDevice(dependencies.pairingService.createPairingCode().code, "device-2", "Other phone");
    assert.ok(other);
    const url = "/api/devices/device-1/state";
    assert.equal((await server.inject({ url })).statusCode, 401);
    assert.equal((await server.inject({ url, headers: { authorization: `Bearer ${other.token}` } })).statusCode, 401);
    const headers = { authorization: `Bearer ${credential.token}` };
    const empty = await server.inject({ url, headers });
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.json(), { storage: null, apps: null, files: null });

    const capturedAt = new Date().toISOString();
    dependencies.deviceService.receiveTelemetry("device-1", {
      deviceName: "Phone", manufacturer: "Google", model: "Pixel", androidVersion: "14", apiLevel: 34,
      agentVersion: "0.1", capabilities: [], batteryPercentage: 80, isCharging: false, capturedAt,
    });
    dependencies.deviceService.receiveStorageSummary("device-1", { totalBytes: 100, usedBytes: 40, availableBytes: 60, capturedAt });
    dependencies.deviceService.receiveAppInventory("device-1", { capturedAt, apps: [] });
    dependencies.deviceService.receiveFileInventory("device-1", { capturedAt, sources: [], files: [] });
    const lastSeenAt = dependencies.deviceRepository.getDevice("device-1")?.lastSeenAt;
    const response = await server.inject({ url, headers });
    assert.equal(response.json().storage.availableBytes, 60);
    assert.deepEqual(response.json().apps.apps, []);
    assert.deepEqual(response.json().files.files, []);
    assert.deepEqual(dependencies.actionService.getActionHistory("device-1"), []);
    assert.equal(dependencies.deviceRepository.getDevice("device-1")?.lastSeenAt, lastSeenAt);
  } finally {
    await server.close();
  }
});
