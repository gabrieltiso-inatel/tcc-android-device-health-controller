import { createHash, timingSafeEqual } from "node:crypto";
import type { DeviceCredential, PairingCode } from "../domain/device.js";
import { PairingRepository } from "../persistence/pairing-repository.js";

export class PairingService {
  constructor(
    private readonly pairing: PairingRepository,
    private readonly now: () => string,
    private readonly createPairingCodeValue: () => string,
    private readonly createToken: () => string,
  ) {}

  createPairingCode(validForMinutes = 5): PairingCode {
    const code = this.createPairingCodeValue();
    const expiresAt = new Date(Date.parse(this.now()) + validForMinutes * 60_000).toISOString();
    const pairingCode = { code, expiresAt };
    this.pairing.savePairingCode(pairingCode);
    return pairingCode;
  }

  pairDevice(code: string, deviceId: string, deviceName: string): DeviceCredential | undefined {
    const pairedAt = this.now();
    const token = this.createToken();
    const paired = this.pairing.saveCredentialWithPairingCode(code, deviceId, deviceName, hashToken(token), pairedAt);
    return paired ? { deviceId, token } : undefined;
  }

  authenticateDevice(deviceId: string, token: string): boolean {
    const expectedHash = this.pairing.getDeviceTokenHash(deviceId);
    return expectedHash ? matchesToken(token, expectedHash) : false;
  }

  authenticateAction(actionId: string, token: string): boolean {
    const expectedHash = this.pairing.getActionTokenHash(actionId);
    return expectedHash ? matchesToken(token, expectedHash) : false;
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function matchesToken(token: string, expectedHash: string): boolean {
  const receivedHash = Buffer.from(hashToken(token), "hex");
  const storedHash = Buffer.from(expectedHash, "hex");
  return receivedHash.length === storedHash.length && timingSafeEqual(receivedHash, storedHash);
}
