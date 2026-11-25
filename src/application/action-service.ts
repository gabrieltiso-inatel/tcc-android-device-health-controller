import type {
  Action,
  ActionOrigin,
  ActionPayload,
  ActionResult,
  ActionResultStatus,
  ActionStatus,
  ActionType,
} from "../domain/action.js";
import {
  isValidAppInventory,
  isValidFileInventory,
  isValidStorageSummary,
  type AppInventory,
  type FileInventory,
  type StorageSummary,
} from "../domain/inventory.js";
import { ActionRepository } from "../persistence/action-repository.js";
import { DeviceRepository } from "../persistence/device-repository.js";
import { InventoryRepository } from "../persistence/inventory-repository.js";

export class ActionService {
  constructor(
    private readonly actions: ActionRepository,
    private readonly devices: DeviceRepository,
    private readonly inventories: InventoryRepository,
    private readonly now: () => string,
    private readonly createIdentifier: () => string,
    private readonly deliveryTimeoutMilliseconds: number,
    private readonly maximumDeliveryAttempts: number,
  ) {}

  createAction(deviceId: string, type: ActionType, origin: ActionOrigin, payload?: ActionPayload): Action | undefined {
    if (!this.supportsAction(deviceId, type)) {
      return undefined;
    }
    const requestedAt = this.now();
    const action: Action = {
      id: this.createIdentifier(),
      deviceId,
      type,
      ...(payload ? { payload } : {}),
      origin,
      status: origin === "controller" ? "pending" : "delivered",
      requestedAt,
      attemptCount: origin === "controller" ? 0 : 1,
      ...(origin === "device" ? { deliveredAt: requestedAt } : {}),
    };
    this.actions.insert(action);
    return action;
  }

  supportsAction(deviceId: string, type: ActionType): boolean {
    return this.devices.getDevice(deviceId)?.capabilities.includes(type) ?? false;
  }

  getPendingActions(deviceId: string): Action[] {
    const deliveredAt = this.now();
    const retryBefore = this.retryBefore(deliveredAt);
    this.actions.expireActions(deviceId, deliveredAt, retryBefore, this.maximumDeliveryAttempts);
    return this.actions.deliverPending(deviceId, deliveredAt, retryBefore, this.maximumDeliveryAttempts);
  }

  getActionHistory(deviceId: string): Action[] {
    const currentTime = this.now();
    this.actions.expireActions(deviceId, currentTime, this.retryBefore(currentTime), this.maximumDeliveryAttempts);
    return this.actions.getActionHistory(deviceId);
  }

  private retryBefore(currentTime: string): string {
    return new Date(Date.parse(currentTime) - this.deliveryTimeoutMilliseconds).toISOString();
  }

  completeAction(
    actionId: string,
    succeeded: boolean,
    message: string,
    resultCode?: string,
    result?: ActionResult,
    status: ActionResultStatus = succeeded ? "completed" : "failed",
  ): Action | undefined {
    const action = this.actions.getAction(actionId);
    if (!action) {
      return undefined;
    }
    if (!openActionStatuses.includes(action.status)) {
      return action.status === status ? action : undefined;
    }
    const completedAt = this.now();
    const resultJson = status === "completed" && result ? JSON.stringify(result) : null;
    const updated = this.actions.updateResult(actionId, status, completedAt, resultCode, message, resultJson);
    if (status === "completed" && result && isStorageSummary(result) && isValidStorageSummary(result)) {
      this.inventories.upsertStorageSnapshot(action.deviceId, result, completedAt);
    }
    if (status === "completed" && result && isAppInventory(result) && isValidAppInventory(result)) {
      this.inventories.upsertAppInventory(action.deviceId, result, completedAt);
    }
    if (status === "completed" && result && isFileInventory(result) && isValidFileInventory(result)) {
      this.inventories.upsertFileInventory(action.deviceId, result, completedAt);
    }
    if (status === "completed") {
      if (action.type === "removeApplication" && action.payload && "applicationId" in action.payload) {
        this.inventories.removeApplication(action.deviceId, action.payload.applicationId);
      }
      if (action.type === "removeFile" && action.payload && "fileId" in action.payload) {
        this.inventories.removeFile(action.deviceId, action.payload.fileId);
      }
    }
    return updated;
  }
}

const openActionStatuses: ActionStatus[] = ["pending", "delivered", "awaiting_approval"];

function isStorageSummary(result: ActionResult): result is StorageSummary {
  return "totalBytes" in result;
}

function isAppInventory(result: ActionResult): result is AppInventory {
  return "apps" in result;
}

function isFileInventory(result: ActionResult): result is FileInventory {
  return "files" in result;
}
