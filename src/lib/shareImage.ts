import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type ShareImageOutcome =
  | { ok: true; method: 'download' | 'share'; fileName: string }
  | { ok: false; reason: 'error' };

/**
 * Takes the PNG produced by react-native-view-shot and hands it off:
 * web downloads it, native opens the system share sheet.
 */
export async function shareCardImage(
  uri: string | undefined | null,
  baseName: string,
): Promise<ShareImageOutcome> {
  const fileName = `${baseName}.png`;
  try {
    if (!uri) return { ok: false, reason: 'error' };
    if (Platform.OS === 'web') {
      if (!uri.startsWith('data:image/')) return { ok: false, reason: 'error' };
      const link = document.createElement('a');
      link.href = uri;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      return { ok: true, method: 'download', fileName };
    }
    if (!uri.startsWith('file:')) return { ok: false, reason: 'error' };
    if (!(await Sharing.isAvailableAsync())) return { ok: false, reason: 'error' };
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: fileName,
    });
    return { ok: true, method: 'share', fileName };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
