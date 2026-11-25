import Fastify from "fastify";
import { registerApiRoutes } from "./api/routes.js";
import { createControllerDependencies } from "./dependencies.js";
import { registerWebRoutes } from "./web/routes.js";

const port = Number(process.env.PORT ?? 3000);

export function createControllerServer(dependencies = createControllerDependencies()) {
  const app = Fastify({ logger: true });
  registerApiRoutes(app, dependencies);

  registerWebRoutes(app, dependencies);

  app.addHook("onClose", () => dependencies.close());
  return app;
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url) {
  createControllerServer().listen({ port, host: "0.0.0.0" });
}
