import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { ActionService } from "./application/action-service.js";
import { DeviceService } from "./application/device-service.js";
import { PairingService } from "./application/pairing-service.js";
import { ActionRepository } from "./persistence/action-repository.js";
import { openDatabase } from "./persistence/database.js";
import { DeviceRepository } from "./persistence/device-repository.js";
import { InventoryRepository } from "./persistence/inventory-repository.js";
import { PairingRepository } from "./persistence/pairing-repository.js";

type ControllerOptions = {
  databasePath?: string;
  now?: () => string;
  createIdentifier?: () => string;
  createPairingCodeValue?: () => string;
  createToken?: () => string;
  deliveryTimeoutMilliseconds?: number;
  maximumDeliveryAttempts?: number;
};

export function createControllerDependencies({
  databasePath = "data/controller.db",
  now = () => new Date().toISOString(),
  createIdentifier = randomUUID,
  createPairingCodeValue = () => randomInt(100_000, 1_000_000).toString(),
  createToken = () => randomBytes(32).toString("base64url"),
  deliveryTimeoutMilliseconds = 60_000,
  maximumDeliveryAttempts = 3,
}: ControllerOptions = {}) {
  const database = openDatabase(databasePath);
  const deviceRepository = new DeviceRepository(database);
  const inventoryRepository = new InventoryRepository(database);
  const actionRepository = new ActionRepository(database);
  const pairingRepository = new PairingRepository(database);
  return {
    deviceRepository,
    inventoryRepository,
    actionRepository,
    deviceService: new DeviceService(deviceRepository, inventoryRepository, now),
    pairingService: new PairingService(pairingRepository, now, createPairingCodeValue, createToken),
    actionService: new ActionService(
      actionRepository, deviceRepository, inventoryRepository,
      now, createIdentifier, deliveryTimeoutMilliseconds, maximumDeliveryAttempts,
    ),
    close: () => database.close(),
  };
}

export type ControllerDependencies = ReturnType<typeof createControllerDependencies>;
