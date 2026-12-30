import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const PREFIX = "enc:v1:";
const IV_LENGTH = 12; // Recommended 96-bit IV for GCM

let cachedKey: Buffer | null = null;
let cachedRawSecret: string | null = null;
let warnedAboutDefaultKey = false;

function getEncryptionKey(): Buffer {
  const configured = process.env.ENCRYPTION_KEY?.trim() ?? "";

  if (cachedKey && cachedRawSecret === configured) {
    return cachedKey;
  }

  let key: Buffer;
  if (configured) {
    if (/^[0-9a-fA-F]{64}$/.test(configured)) {
      key = Buffer.from(configured, "hex");
    } else {
      key = crypto.createHash("sha256").update(configured, "utf8").digest();
    }
  } else {
    if (!warnedAboutDefaultKey && process.env.NODE_ENV === "production") {
      console.warn(
        "[DraftSpace Security] ENCRYPTION_KEY is not set. Using derived fallback key; set a 32-byte hex ENCRYPTION_KEY in production."
      );
      warnedAboutDefaultKey = true;
    }
    key = crypto
      .createHash("sha256")
      .update("draftspace-local-dev-encryption-key-v1", "utf8")
      .digest();
  }

  cachedRawSecret = configured;
  cachedKey = key;
  return key;
}

export function isEncryptedPayload(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptText(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptText(storedValue: string): string {
  if (!isEncryptedPayload(storedValue)) {
    // Backward compatibility for legacy unencrypted rows
    return storedValue;
  }

  const parts = storedValue.slice(PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Encrypted payload has an invalid format.");
  }

  const [ivHex, authTagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const ciphertext = Buffer.from(ciphertextHex, "hex");

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function resetEncryptionKeyCacheForTests(): void {
  cachedKey = null;
  cachedRawSecret = null;
}
