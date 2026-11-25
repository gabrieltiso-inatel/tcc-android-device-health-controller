import type { AppInventory, FileInventory, StorageSummary } from "./inventory.js";

export type ActionType =
  | "collectTelemetry"
  | "collectStorageSummary"
  | "collectAppInventory"
  | "collectFileInventory"
  | "removeApplication"
  | "removeFile";
export type ActionOrigin = "controller" | "device";
export type ActionStatus =
  | "pending"
  | "delivered"
  | "awaiting_approval"
  | "completed"
  | "cancelled"
  | "failed"
  | "expired";
export type ActionResultStatus = "awaiting_approval" | "completed" | "cancelled" | "failed";

export type ApplicationTarget = {
  applicationId: string;
  expectedVersionCode?: number;
};

export type FileTarget = {
  fileId: string;
  expectedRevision?: string;
};

export type ActionPayload = ApplicationTarget | FileTarget;

export type ActionResult = StorageSummary | AppInventory | FileInventory;

export type Action = {
  id: string;
  deviceId: string;
  type: ActionType;
  payload?: ActionPayload;
  origin: ActionOrigin;
  status: ActionStatus;
  requestedAt: string;
  attemptCount: number;
  deliveredAt?: string;
  completedAt?: string;
  resultCode?: string;
  resultMessage?: string;
  result?: ActionResult;
};
