import type { DatabaseSync } from "node:sqlite";
import type { PairingCode } from "../domain/device.js";

export class PairingRepository {
  constructor(private readonly database: DatabaseSync) {}

  savePairingCode(pairingCode: PairingCode): void {
    this.database.prepare("INSERT INTO pairing_codes (code, expires_at) VALUES (?, ?)")
      .run(pairingCode.code, pairingCode.expiresAt);
  }

  saveCredentialWithPairingCode(code: string, deviceId: string, deviceName: string, tokenHash: string, pairedAt: string): boolean {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const consumed = this.database.prepare(`
        UPDATE pairing_codes SET used_at = ?
        WHERE code = ? AND used_at IS NULL AND expires_at >= ?
      `).run(pairedAt, code, pairedAt);
      if (consumed.changes === 0) {
        this.database.exec("ROLLBACK");
        return false;
      }
      this.database.prepare(`
        INSERT INTO device_credentials (device_id, device_name, token_hash, paired_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(device_id) DO UPDATE SET device_name = excluded.device_name,
        token_hash = excluded.token_hash, paired_at = excluded.paired_at
      `).run(deviceId, deviceName, tokenHash, pairedAt);
      this.database.exec("COMMIT");
      return true;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  getDeviceTokenHash(deviceId: string): string | undefined {
    const row = this.database.prepare("SELECT token_hash FROM device_credentials WHERE device_id = ?")
      .get(deviceId) as { token_hash: string } | undefined;
    return row?.token_hash;
  }

  getActionTokenHash(actionId: string): string | undefined {
    const row = this.database.prepare(`
      SELECT credentials.token_hash FROM actions
      JOIN device_credentials credentials ON credentials.device_id = actions.device_id
      WHERE actions.id = ?
    `).get(actionId) as { token_hash: string } | undefined;
    return row?.token_hash;
  }
}
