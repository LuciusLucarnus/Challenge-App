export const CODE_LENGTH = 6;

/** No 0/O or 1/I so codes are easy to read out loud and type. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Uppercase letters and digits only, at most six characters. */
export function normalizeCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}

function randomChars(n: number): string {
  let out = '';
  for (let i = 0; i < n; i += 1) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

/**
 * Six characters: two letters from the challenge name plus four random ones,
 * for example "LAUF66" or "PUNKT4". Avoids codes that are already taken.
 */
export function generateInviteCode(title: string, taken: string[] = []): string {
  const letters = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  let prefix = letters.slice(0, 2);
  while (prefix.length < 2) prefix += randomChars(1);
  const used = new Set(taken.map((t) => normalizeCode(t)));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const code = prefix + randomChars(CODE_LENGTH - 2);
    if (!used.has(code)) return code;
  }
  return randomChars(CODE_LENGTH);
}
