import type { FastifyInstance } from "fastify";
import type { ControllerDependencies } from "../dependencies.js";
import type { ActionPayload, ActionResult, ActionType } from "../domain/action.js";
import type { Telemetry } from "../domain/device.js";
import { withConnectionStatus } from "../domain/device.js";
import {
  isValidAppInventory,
  isValidFileInventory,
  isValidStorageSummary,
  type AppInventory,
  type FileInventory,
  type StorageSummary,
} from "../domain/inventory.js";
import { authenticateDeviceRequest, readBearerToken, unauthorized } from "./auth.js";
import {
  actionResultSchema,
  actionSchema,
  appInventorySchema,
  fileInventorySchema,
  pairingSchema,
  storageSummarySchema,
  telemetrySchema,
} from "./schemas.js";

type PairingRequest = {
  code: string;
  deviceId: string;
  deviceName: string;
};

type ActionResultRequest = {
  succeeded: boolean;
  status?: "awaiting_approval" | "completed" | "cancelled" | "failed";
  message: string;
  errorCode?: string;
  result?: ActionResult;
};

type ActionRequest = {
  type: ActionType;
  payload?: ActionPayload;
};

export function registerApiRoutes(app: FastifyInstance, dependencies: ControllerDependencies): void {
  const { deviceRepository, inventoryRepository, actionRepository, deviceService, pairingService, actionService } = dependencies;
  app.get("/health", async () => ({ status: "ok" }));
  app.get("/api/devices", async () => ({ devices: deviceRepository.listDevices().map(withConnectionStatus) }));

  app.post("/api/pairing-codes", async (_request, reply) =>
    reply.code(201).send({ pairingCode: pairingService.createPairingCode() }),
  );

  app.post<{ Body: PairingRequest }>(
    "/api/devices/pair",
    { schema: { body: pairingSchema } },
    async (request, reply) => {
      const credential = pairingService.pairDevice(request.body.code, request.body.deviceId, request.body.deviceName.trim());
      return credential
        ? reply.code(201).send({ token: credential.token })
        : reply.code(400).send({ message: "Pairing code is invalid or expired" });
    },
  );

  app.post<{ Params: { deviceId: string }; Body: Telemetry }>(
    "/api/devices/:deviceId/telemetry",
    { schema: { body: telemetrySchema } },
    async (request, reply) => {
      if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
        return unauthorized(reply);
      }
      return { device: deviceService.receiveTelemetry(request.params.deviceId, request.body) };
    },
  );

  app.get<{ Params: { deviceId: string } }>("/api/devices/:deviceId/state", async (request, reply) => {
    reply.header("cache-control", "no-dependencies");
    if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
      return unauthorized(reply);
    }
    return {
      storage: inventoryRepository.getStorageSnapshot(request.params.deviceId) ?? null,
      apps: inventoryRepository.getAppInventorySnapshot(request.params.deviceId) ?? null,
      files: inventoryRepository.getFileInventorySnapshot(request.params.deviceId) ?? null,
    };
  });

  app.post<{ Params: { deviceId: string }; Body: StorageSummary }>(
    "/api/devices/:deviceId/storage",
    { schema: { body: storageSummarySchema } },
    async (request, reply) => {
      if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
        return unauthorized(reply);
      }
      if (!isValidStorageSummary(request.body)) {
        return reply.code(400).send({ message: "Storage summary is inconsistent" });
      }
      return { storage: deviceService.receiveStorageSummary(request.params.deviceId, request.body) };
    },
  );

  app.post<{ Params: { deviceId: string }; Body: AppInventory }>(
    "/api/devices/:deviceId/apps",
    { schema: { body: appInventorySchema } },
    async (request, reply) => {
      if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
        return unauthorized(reply);
      }
      if (!isValidAppInventory(request.body)) {
        return reply.code(400).send({ message: "App inventory is inconsistent" });
      }
      return { apps: deviceService.receiveAppInventory(request.params.deviceId, request.body) };
    },
  );

  app.post<{ Params: { deviceId: string }; Body: FileInventory }>(
    "/api/devices/:deviceId/files",
    { schema: { body: fileInventorySchema } },
    async (request, reply) => {
      if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
        return unauthorized(reply);
      }
      if (!isValidFileInventory(request.body)) {
        return reply.code(400).send({ message: "File inventory is inconsistent" });
      }
      return { files: deviceService.receiveFileInventory(request.params.deviceId, request.body) };
    },
  );

  app.get<{ Params: { deviceId: string } }>("/api/devices/:deviceId/actions", async (request, reply) => {
    if (!authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)) {
      return unauthorized(reply);
    }
    deviceService.recordDeviceContact(request.params.deviceId);
    return { actions: actionService.getPendingActions(request.params.deviceId) };
  });

  app.get<{ Params: { deviceId: string } }>("/api/devices/:deviceId/history", async (request, reply) => {
    if (
      request.headers.authorization &&
      !authenticateDeviceRequest(request.headers.authorization, request.params.deviceId, pairingService)
    ) {
      return unauthorized(reply);
    }
    return { actions: actionService.getActionHistory(request.params.deviceId) };
  });

  app.post<{ Params: { deviceId: string }; Body: ActionRequest }>(
    "/api/devices/:deviceId/actions",
    { schema: { body: actionSchema } },
    async (request, reply) => {
      if (!deviceRepository.getDevice(request.params.deviceId)) {
        return reply.code(404).send({ message: "Device not found" });
      }
      const authorization = request.headers.authorization;
      const origin = authorization ? "device" : "controller";
      if (authorization && !authenticateDeviceRequest(authorization, request.params.deviceId, pairingService)) {
        return unauthorized(reply);
      }
      const hasPayload = request.body.payload !== undefined;
      const requiresPayload = request.body.type === "removeApplication" || request.body.type === "removeFile";
      if (hasPayload !== requiresPayload) {
        return reply.code(400).send({ message: "Action payload is invalid" });
      }
      if (request.body.type === "removeApplication" && (!request.body.payload || !('applicationId' in request.body.payload))) {
        return reply.code(400).send({ message: "Application target is invalid" });
      }
      if (request.body.type === "removeFile" && (!request.body.payload || !('fileId' in request.body.payload))) {
        return reply.code(400).send({ message: "File target is invalid" });
      }
      if (!actionService.supportsAction(request.params.deviceId, request.body.type)) {
        return reply.code(409).send({ message: "Action is not supported by this device" });
      }
      const action = actionService.createAction(request.params.deviceId, request.body.type, origin, request.body.payload);
      return reply.code(201).send({ action });
    },
  );

  app.post<{ Params: { actionId: string }; Body: ActionResultRequest }>(
    "/api/actions/:actionId/result",
    { schema: { body: actionResultSchema } },
    async (request, reply) => {
      const token = readBearerToken(request.headers.authorization);
      if (!token || !pairingService.authenticateAction(request.params.actionId, token)) {
        return unauthorized(reply);
      }
      if (request.body.succeeded && request.body.result && "totalBytes" in request.body.result && !isValidStorageSummary(request.body.result)) {
        return reply.code(400).send({ message: "Storage summary is inconsistent" });
      }
      if (request.body.succeeded && request.body.result && "apps" in request.body.result && !isValidAppInventory(request.body.result)) {
        return reply.code(400).send({ message: "App inventory is inconsistent" });
      }
      if (request.body.succeeded && request.body.result && "files" in request.body.result && !isValidFileInventory(request.body.result)) {
        return reply.code(400).send({ message: "File inventory is inconsistent" });
      }
      const status = request.body.status ?? (request.body.succeeded ? "completed" : "failed");
      if (status === "completed" && !request.body.succeeded) {
        return reply.code(400).send({ message: "Completed action must succeed" });
      }
      if (status !== "completed" && request.body.succeeded) {
        return reply.code(400).send({ message: "Non-completed action cannot succeed" });
      }
      const action = actionService.completeAction(
        request.params.actionId,
        request.body.succeeded,
        request.body.message,
        request.body.errorCode,
        request.body.result,
        status,
      );
      if (action) {
        return { action };
      }
      return actionRepository.getAction(request.params.actionId)
        ? reply.code(409).send({ message: "Action is already finalized" })
        : reply.code(404).send({ message: "Pending action not found" });
    },
  );
}
