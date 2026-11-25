import type { ActionType } from "./action.js";

export type Telemetry = {
  deviceName: string;
  manufacturer: string;
  model: string;
  androidVersion: string;
  apiLevel: number;
  agentVersion: string;
  capabilities: ActionType[];
  batteryPercentage: number;
  isCharging: boolean;
  capturedAt: string;
};

export type Device = Telemetry & { id: string; lastSeenAt: string };

export type PairingCode = {
  code: string;
  expiresAt: string;
};

export type DeviceCredential = {
  deviceId: string;
  token: string;
};

export type DeviceWithConnectionStatus = Device & { status: "online" | "stale" };

export function withConnectionStatus(device: Device): DeviceWithConnectionStatus {
  return { ...device, status: Date.now() - Date.parse(device.lastSeenAt) <= 60_000 ? "online" : "stale" };
}
