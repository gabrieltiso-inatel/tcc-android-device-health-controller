import type { FastifyInstance } from "fastify";
import type { ControllerDependencies } from "../dependencies.js";
import { withConnectionStatus } from "../domain/device.js";
import { renderDashboard } from "./dashboard-page.js";
import { renderDeviceDetail } from "./device-page.js";

export function registerWebRoutes(app: FastifyInstance, dependencies: ControllerDependencies): void {
  const { deviceRepository, inventoryRepository, actionService } = dependencies;
  app.get<{ Params: { deviceId: string } }>("/devices/:deviceId", async (request, reply) => {
    const device = deviceRepository.getDevice(request.params.deviceId);
    if (!device) {
      return reply.code(404).type("text/html; charset=utf-8").send("<h1>Device not found</h1>");
    }
    return reply.type("text/html; charset=utf-8").send(
      renderDeviceDetail(
        device,
        actionService.getActionHistory(device.id),
        inventoryRepository.getStorageSnapshot(device.id),
        inventoryRepository.getAppInventorySnapshot(device.id),
        inventoryRepository.getFileInventorySnapshot(device.id),
      ),
    );
  });

  app.get("/", async (_request, reply) => {
    reply.type("text/html; charset=utf-8");
    return renderDashboard(deviceRepository.listDevices().map(withConnectionStatus));
  });
}
