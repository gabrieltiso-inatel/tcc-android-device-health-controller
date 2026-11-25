import type { DatabaseSync } from "node:sqlite";
import type { ActionType } from "../domain/action.js";
import type { Device, Telemetry } from "../domain/device.js";

type DeviceRow = {
  id: string;
  device_name: string;
  battery_percentage: number;
  is_charging: number;
  captured_at: string;
  last_seen_at: string;
  manufacturer: string;
  model: string;
  android_version: string;
  api_level: number;
  agent_version: string;
  capabilities_json: string;
};

function toDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    deviceName: row.device_name,
    manufacturer: row.manufacturer,
    model: row.model,
    androidVersion: row.android_version,
    apiLevel: row.api_level,
    agentVersion: row.agent_version,
    capabilities: JSON.parse(row.capabilities_json) as ActionType[],
    batteryPercentage: row.battery_percentage,
    isCharging: Boolean(row.is_charging),
    capturedAt: row.captured_at,
    lastSeenAt: row.last_seen_at,
  };
}

export class DeviceRepository {
  constructor(private readonly database: DatabaseSync) {}

  saveTelemetry(deviceId: string, telemetry: Telemetry, lastSeenAt: string): Device {
    this.database.prepare(`
      INSERT INTO devices (
        id, device_name, battery_percentage, is_charging, captured_at, last_seen_at,
        manufacturer, model, android_version, api_level, agent_version, capabilities_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET device_name = excluded.device_name,
      battery_percentage = excluded.battery_percentage, is_charging = excluded.is_charging,
      captured_at = excluded.captured_at, last_seen_at = excluded.last_seen_at,
      manufacturer = excluded.manufacturer, model = excluded.model,
      android_version = excluded.android_version, api_level = excluded.api_level,
      agent_version = excluded.agent_version, capabilities_json = excluded.capabilities_json
    `).run(
      deviceId,
      telemetry.deviceName,
      telemetry.batteryPercentage,
      Number(telemetry.isCharging),
      telemetry.capturedAt,
      lastSeenAt,
      telemetry.manufacturer,
      telemetry.model,
      telemetry.androidVersion,
      telemetry.apiLevel,
      telemetry.agentVersion,
      JSON.stringify(telemetry.capabilities),
    );
    return { id: deviceId, ...telemetry, lastSeenAt };
  }

  listDevices(): Device[] {
    return (this.database.prepare("SELECT * FROM devices ORDER BY last_seen_at DESC").all() as DeviceRow[]).map(toDevice);
  }

  getDevice(deviceId: string): Device | undefined {
    const row = this.database.prepare("SELECT * FROM devices WHERE id = ?").get(deviceId) as DeviceRow | undefined;
    return row ? toDevice(row) : undefined;
  }

  recordDeviceContact(deviceId: string, receivedAt: string): void {
    this.database.prepare("UPDATE devices SET last_seen_at = ? WHERE id = ?").run(receivedAt, deviceId);
  }
}
