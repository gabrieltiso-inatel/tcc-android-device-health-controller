import { type DeviceWithConnectionStatus } from "../domain/device.js";
import { emptyState, escapeHtml, relativeTime, statusBadge } from "./components.js";
import { page } from "./layout.js";

export function renderDashboard(devices: DeviceWithConnectionStatus[]): string {
  const rows = devices.map((device) => `
    <tr>
      <td data-label="Device">
        <a class="device-link" href="/devices/${encodeURIComponent(device.id)}">${escapeHtml(device.deviceName)}</a>
        <span class="subtext">${escapeHtml(device.manufacturer)} ${escapeHtml(device.model)}</span>
      </td>
      <td data-label="Status">${statusBadge(device.status)}</td>
      <td data-label="Battery">
        <strong>${device.batteryPercentage}%</strong>
        <span class="subtext">${device.isCharging ? "Charging" : "Not charging"}</span>
      </td>
      <td data-label="Last contact">${relativeTime(device.lastSeenAt)}</td>
    </tr>
  `).join("");
  return page("Devices", `
    <header class="page-header">
      <div>
        <p class="eyebrow">Your devices</p>
        <h1>Devices</h1>
        <p class="hint">Health, storage and actions in one place.</p>
      </div>
      <span class="count-pill">${devices.length} device(s)</span>
    </header>
    <section class="card">
      <div class="section-heading">
        <h2>Device overview</h2>
        <span class="hint">Updates automatically</span>
      </div>
      ${rows ? `
        <table>
          <thead>
            <tr>
              <th>Device</th>
              <th>Status</th>
              <th>Battery</th>
              <th>Last contact</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      ` : emptyState("No devices yet", "Use Add device to create a pairing code, then connect your Android agent.")}
    </section>
  `, true);
}
