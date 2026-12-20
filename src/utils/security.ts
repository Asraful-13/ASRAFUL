function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

export async function hashPin(pin: string, saltBase64: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = base64ToBytes(saltBase64);
  const saltBuffer = new Uint8Array(saltBytes).buffer;
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(derived));
}

export async function verifyPin(pin: string, saltBase64: string, expectedHash: string): Promise<boolean> {
  if (!saltBase64 || !expectedHash) return false;
  const actualHash = await hashPin(pin, saltBase64);
  if (actualHash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHash.length; i++) {
    diff |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export async function isBiometricSupported(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !('PublicKeyCredential' in window) ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(userName: string): Promise<string> {
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: 'Itika Parvin',
      },
      user: {
        id: userId,
        name: userName || 'itika-parvin',
        displayName: userName || 'Itika Parvin',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('BIOMETRIC_CANCELLED');
  }
  return bytesToBase64(new Uint8Array(credential.rawId));
}

export async function authenticateBiometric(credentialIdBase64: string): Promise<boolean> {
  if (!credentialIdBase64) return false;
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const rawId = base64ToBytes(credentialIdBase64);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: new Uint8Array(rawId).buffer,
          type: 'public-key',
        },
      ],
      userVerification: 'required',
      timeout: 60_000,
    },
  });

  return !!assertion;
}

export function maskAccountNumber(accountNumber: string, reveal: boolean): string {
  const clean = accountNumber.trim();
  if (!clean) return '—';
  if (reveal) {
    const digitsOnly = clean.replace(/\s+/g, '');
    if (/^\d{8,}$/.test(digitsOnly)) {
      return digitsOnly.replace(/(.{4})/g, '$1 ').trim();
    }
    return clean;
  }
  const stripped = clean.replace(/[\s-]/g, '');
  if (stripped.length <= 4) {
    return '•'.repeat(Math.max(4, stripped.length));
  }
  const last4 = stripped.slice(-4);
  const hiddenCount = Math.max(4, Math.min(stripped.length - 4, 8));
  const groups = Math.ceil(hiddenCount / 4);
  const maskedPrefix = Array.from({ length: groups }, (_, i) => {
    const rem = hiddenCount - i * 4;
    return '•'.repeat(Math.min(4, rem));
  }).join(' ');
  return `${maskedPrefix} ${last4}`;
}
