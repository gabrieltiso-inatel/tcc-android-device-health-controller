import type { Action, ActionType } from "../domain/action.js";
import type { Device } from "../domain/device.js";

export const activeStatuses = ["pending", "delivered", "awaiting_approval"];

export function statusBadge(status: string): string {
  const labels: Record<string, string> = { awaiting_approval: "Awaiting approval", stale: "No recent contact", online: "Online" };
  return `
    <span class="status-pill ${escapeHtml(status)}">${labels[status] ?? escapeHtml(status.charAt(0).toUpperCase() + status.slice(1))}</span>
  `;
}

export function actionLabel(type: ActionType): string {
  const labels: Record<ActionType, string> = {
    collectTelemetry: "Update device",
    collectStorageSummary: "Update storage",
    collectAppInventory: "Update apps",
    collectFileInventory: "Update files",
    removeApplication: "Remove application",
    removeFile: "Remove file",
  };
  return labels[type];
}

export function emptyState(title: string, message: string): string {
  return `
    <div class="empty-state">
      <strong>${title}</strong>
      <p>${message}</p>
    </div>
  `;
}

export function relativeTime(value: string): string {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return escapeHtml(value);
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  const label = seconds < 60 ? "just now"
    : seconds < 3_600 ? `${Math.floor(seconds / 60)}m ago`
    : seconds < 86_400 ? `${Math.floor(seconds / 3_600)}h ago`
    : `${Math.floor(seconds / 86_400)}d ago`;
  return `
    <time datetime="${escapeHtml(value)}" title="${escapeHtml(value)}">${label}</time>
  `;
}

export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return unit === 0 ? `${bytes} B` : `${size.toFixed(1)} ${units[unit]}`;
}

export function escapeHtml(value: string): string {
  const replacements: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" };
  return value.replace(/[&<>'"]/g, (character) => replacements[character] ?? character);
}

export function collectionButton(device: Device, actions: Action[], type: ActionType, label: string): string {
  if (!device.capabilities.includes(type)) return '<span class="hint">Update unavailable on this agent.</span>';
  const active = actions.some((action) => action.type === type && activeStatuses.includes(action.status));
  return `
    <button class="secondary" type="button" data-action="${type}"${active ? " disabled" : ""}>${active ? "Update in progress…" : label}</button>
  `;
}

export function removalButton(type: ActionType, target: string, name: string, revision: string, active?: Action): string {
  return `
    <button class="danger" type="button" data-action="${type}" data-target="${escapeHtml(target)}" data-name="${escapeHtml(name)}" data-revision="${escapeHtml(revision)}"${active ? " disabled" : ""}>${active ? (active.status === "awaiting_approval" ? "Awaiting approval" : "Removal in progress…") : "Remove"}</button>
  `;
}

export function listSearch(id: string, label: string): string {
  return `
    <div class="list-toolbar">
      <label for="${id}-search">${label}</label>
      <input id="${id}-search" type="search" data-search-filter placeholder="Type a name…" autocomplete="off">
    </div>
  `;
}

export function listFooter(): string {
  return `
    <p data-list-empty class="empty-state" hidden>No matching entries.</p>
    <div class="pagination">
      <button class="secondary" type="button" data-page="previous">Previous</button>
      <span data-page-label class="hint"></span>
      <button class="secondary" type="button" data-page="next">Next</button>
    </div>
  `;
}
