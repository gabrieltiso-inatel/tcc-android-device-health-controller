import type { Device, Telemetry } from "../domain/device.js";
import {
  isValidAppInventory,
  isValidFileInventory,
  isValidStorageSummary,
  type AppInventory,
  type AppInventorySnapshot,
  type FileInventory,
  type FileInventorySnapshot,
  type StorageSnapshot,
  type StorageSummary,
} from "../domain/inventory.js";
import { DeviceRepository } from "../persistence/device-repository.js";
import { InventoryRepository } from "../persistence/inventory-repository.js";

export class DeviceService {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly inventories: InventoryRepository,
    private readonly now: () => string,
  ) {}

  receiveTelemetry(deviceId: string, telemetry: Telemetry): Device {
    return this.devices.saveTelemetry(deviceId, telemetry, this.now());
  }

  recordDeviceContact(deviceId: string): void {
    this.devices.recordDeviceContact(deviceId, this.now());
  }

  receiveStorageSummary(deviceId: string, summary: StorageSummary): StorageSnapshot {
    if (!isValidStorageSummary(summary)) {
      throw new RangeError("Storage summary is inconsistent");
    }
    const receivedAt = this.now();
    this.inventories.upsertStorageSnapshot(deviceId, summary, receivedAt);
    this.devices.recordDeviceContact(deviceId, receivedAt);
    return this.inventories.getStorageSnapshot(deviceId) as StorageSnapshot;
  }

  receiveAppInventory(deviceId: string, inventory: AppInventory): AppInventorySnapshot {
    if (!isValidAppInventory(inventory)) {
      throw new RangeError("App inventory is inconsistent");
    }
    const receivedAt = this.now();
    this.inventories.upsertAppInventory(deviceId, inventory, receivedAt);
    this.devices.recordDeviceContact(deviceId, receivedAt);
    return this.inventories.getAppInventorySnapshot(deviceId) ?? { ...inventory, receivedAt };
  }

  receiveFileInventory(deviceId: string, inventory: FileInventory): FileInventorySnapshot {
    if (!isValidFileInventory(inventory)) {
      throw new RangeError("File inventory is inconsistent");
    }
    const receivedAt = this.now();
    this.inventories.upsertFileInventory(deviceId, inventory, receivedAt);
    this.devices.recordDeviceContact(deviceId, receivedAt);
    return this.inventories.getFileInventorySnapshot(deviceId) ?? { ...inventory, receivedAt };
  }
}
