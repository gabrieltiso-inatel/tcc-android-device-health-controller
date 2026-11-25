import type { DatabaseSync } from "node:sqlite";
import type { Action, ActionPayload, ActionResult, ActionResultStatus, ActionType } from "../domain/action.js";

type ActionRow = {
  id: string;
  device_id: string;
  type: ActionType;
  payload_json: string | null;
  origin: "controller" | "device";
  status: "pending" | "delivered" | "awaiting_approval" | "completed" | "cancelled" | "failed" | "expired";
  requested_at: string;
  delivered_at: string | null;
  completed_at: string | null;
  result_message: string | null;
  result_code: string | null;
  result_json: string | null;
  attempt_count: number;
};

function toAction(row: ActionRow): Action {
  return {
    id: row.id,
    deviceId: row.device_id,
    type: row.type,
    ...(row.payload_json ? { payload: JSON.parse(row.payload_json) as ActionPayload } : {}),
    origin: row.origin,
    status: row.status,
    requestedAt: row.requested_at,
    attemptCount: row.attempt_count,
    ...(row.delivered_at ? { deliveredAt: row.delivered_at } : {}),
    ...(row.completed_at ? { completedAt: row.completed_at } : {}),
    ...(row.result_code ? { resultCode: row.result_code } : {}),
    ...(row.result_message ? { resultMessage: row.result_message } : {}),
    ...(row.result_json ? { result: JSON.parse(row.result_json) as ActionResult } : {}),
  };
}

export class ActionRepository {
  constructor(private readonly database: DatabaseSync) {}

  insert(action: Action): void {
    this.database.prepare(`
      INSERT INTO actions (id, device_id, type, payload_json, origin, status, requested_at, delivered_at, attempt_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      action.id,
      action.deviceId,
      action.type,
      action.payload ? JSON.stringify(action.payload) : null,
      action.origin,
      action.status,
      action.requestedAt,
      action.deliveredAt ?? null,
      action.attemptCount,
    );
  }

  deliverPending(deviceId: string, deliveredAt: string, retryBefore: string, maximumDeliveryAttempts: number): Action[] {
    const rows = this.database.prepare(`
      SELECT * FROM actions
      WHERE device_id = ? AND origin = 'controller' AND (
        status = 'pending' OR
        (status = 'delivered' AND delivered_at <= ? AND attempt_count < ?)
      )
      ORDER BY requested_at ASC
    `).all(deviceId, retryBefore, maximumDeliveryAttempts) as ActionRow[];
    const update = this.database.prepare(`
      UPDATE actions SET status = 'delivered', delivered_at = ?, attempt_count = attempt_count + 1
      WHERE id = ?
    `);
    for (const row of rows) {
      update.run(deliveredAt, row.id);
    }
    return rows.map((row) => toAction({
      ...row,
      status: "delivered",
      delivered_at: deliveredAt,
      attempt_count: row.attempt_count + 1,
    }));
  }

  expireActions(deviceId: string, currentTime: string, retryBefore: string, maximumDeliveryAttempts: number): void {
    this.database.prepare(`
      UPDATE actions SET status = 'expired', completed_at = ?, result_code = 'execution_timeout',
      result_message = 'Action execution timed out'
      WHERE device_id = ? AND origin = 'device' AND status = 'delivered' AND delivered_at <= ?
    `).run(currentTime, deviceId, retryBefore);
    this.database.prepare(`
      UPDATE actions SET status = 'expired', completed_at = ?, result_code = 'delivery_timeout',
      result_message = 'Action delivery timed out'
      WHERE device_id = ? AND origin = 'controller' AND status = 'delivered'
      AND delivered_at <= ? AND attempt_count >= ?
    `).run(currentTime, deviceId, retryBefore, maximumDeliveryAttempts);
  }

  getActionHistory(deviceId: string): Action[] {
    const rows = this.database.prepare("SELECT * FROM actions WHERE device_id = ? ORDER BY requested_at DESC").all(deviceId) as ActionRow[];
    return rows.map(toAction);
  }

  getAction(actionId: string): Action | undefined {
    const row = this.database.prepare("SELECT * FROM actions WHERE id = ?").get(actionId) as ActionRow | undefined;
    return row ? toAction(row) : undefined;
  }

  updateResult(
    actionId: string,
    status: ActionResultStatus,
    completedAt: string,
    resultCode: string | undefined,
    message: string,
    resultJson: string | null,
  ): Action {
    this.database.prepare("UPDATE actions SET status = ?, completed_at = ?, result_code = ?, result_message = ?, result_json = ? WHERE id = ?")
      .run(status, status === "awaiting_approval" ? null : completedAt, resultCode ?? null, message, resultJson, actionId);
    return this.getAction(actionId) as Action;
  }
}
