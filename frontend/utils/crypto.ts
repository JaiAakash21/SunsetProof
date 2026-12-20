/**
 * Deterministic normalization and SHA-256 fingerprinting via Web Crypto API.
 * Mirrors the conservative contract/document dual-hashing behavior.
 */

export function normalizeSpecText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

export async function sha256Hex(input: string): Promise<string> {
  const normalized = normalizeSpecText(input);
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  // Defensive fallback only if Web Crypto is unavailable in an insecure context
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < data.length; i += 1) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= data[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}`.repeat(4);
}

export async function computeDualFingerprints(
  contractSectionText: string,
  nonContractText: string
): Promise<{ contractHash: string; documentHash: string }> {
  const normalizedContract = normalizeSpecText(contractSectionText);
  const normalizedNonContract = normalizeSpecText(nonContractText);
  const fullDocument = `${normalizedContract}\n---\n${normalizedNonContract}`;

  const [contractHash, documentHash] = await Promise.all([
    sha256Hex(normalizedContract),
    sha256Hex(fullDocument),
  ]);

  return { contractHash, documentHash };
}

export function shortHash(hash: string | undefined | null, length = 12): string {
  if (!hash) return '—';
  return hash.slice(0, length);
}
