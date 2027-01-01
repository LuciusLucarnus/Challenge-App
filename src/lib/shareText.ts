import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

export type ShareTextOutcome =
  | { ok: true; method: 'share' | 'clipboard' }
  | { ok: false; reason: 'cancelled' | 'error' };

function legacyCopyOnWeb(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    if (Platform.OS === 'web') return legacyCopyOnWeb(text);
    return false;
  }
}

/**
 * Shares plain text. Native opens the system share sheet; web uses the Web
 * Share API where available and copies to the clipboard otherwise.
 */
export async function shareText(text: string): Promise<ShareTextOutcome> {
  try {
    if (Platform.OS === 'web') {
      // Touch devices get the native share sheet where the browser has one.
      // Desktop browsers copy the text; their share API often does nothing.
      const touch =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const nav =
        typeof navigator !== 'undefined'
          ? (navigator as Navigator & { share?: (data: { text: string }) => Promise<void> })
          : null;
      if (touch && nav?.share) {
        try {
          await nav.share({ text });
          return { ok: true, method: 'share' };
        } catch (err) {
          if ((err as { name?: string } | null)?.name === 'AbortError') {
            return { ok: false, reason: 'cancelled' };
          }
        }
      }
      return (await copyToClipboard(text))
        ? { ok: true, method: 'clipboard' }
        : { ok: false, reason: 'error' };
    }
    const result = await Share.share({ message: text });
    if (result.action === Share.dismissedAction) return { ok: false, reason: 'cancelled' };
    return { ok: true, method: 'share' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
