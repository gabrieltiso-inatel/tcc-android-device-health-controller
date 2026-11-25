import { webClientScript } from "./client.js";
import { escapeHtml } from "./components.js";
import { webStyles } from "./styles.js";

export function page(title: string, content: string, pairing = false, deviceId = ""): string {
  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>${escapeHtml(title)} — Device Health</title>
        <style>${webStyles}</style>
      </head>
      <body data-device-id="${escapeHtml(deviceId)}">
        <main>
          <div class="app-bar">
            <a href="/" class="brand">
              <span class="brand-mark">DH</span>
              Device Health
            </a>
            <span class="hint">Controller</span>
            ${pairing ? '<button type="button" data-pair>Add device</button>' : ""}
          </div>
          <p id="request-status" role="status" aria-live="polite" hidden></p>
          <p id="connection-status" role="status" hidden></p>
          ${pairing ? `
            <section class="card pairing-card" id="pairing-card" hidden>
              <p class="eyebrow">Connect your Android agent</p>
              <p id="pairing-code" class="pairing-code"></p>
              <p class="hint">Enter this code in the agent. It expires in 5 minutes.</p>
            </section>
          ` : ""}
          <div id="live-content">${content}</div>
          <footer class="hint">Device Health · Readings reflect the last successful collection.</footer>
        </main>
        <script>${webClientScript}</script>
      </body>
    </html>
  `;
}
