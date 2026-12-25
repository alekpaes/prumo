/** Tudo que sai do app: copiar, compartilhar e salvar arquivos. */
import { claudeFeature, env } from './ambiente';

export type Outcome = 'ok' | 'copiado' | 'cancelado' | 'falhou';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Navegadores mais fechados só aceitam o jeito antigo.
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;top:0;opacity:0';
    (document.querySelector('dialog[open]') ?? document.body).append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}

const cancelled = (e: unknown): boolean => /cancel|abort/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`);

export async function shareText(title: string, text: string): Promise<Outcome> {
  try {
    if (env === 'app') {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text });
      return 'ok';
    }
    if (env === 'navegador' && navigator.share) {
      await navigator.share({ title, text });
      return 'ok';
    }
  } catch (e) {
    if (cancelled(e)) return 'cancelado';
  }
  return (await copyText(text)) ? 'copiado' : 'falhou';
}

const toBase64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function saveFile(name: string, data: string | ArrayBuffer, mime: string): Promise<Outcome> {
  try {
    if (env === 'app') {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
      const { uri } = await Filesystem.writeFile({ path: name, data: toBase64(bytes), directory: Directory.Cache });
      await Share.share({ files: [uri] });
      return 'ok';
    }
    if (env === 'claude') {
      const downloads = await claudeFeature<{ save(r: { filename: string; data: string | ArrayBuffer }): Promise<unknown> }>('downloads');
      if (!downloads) return 'falhou';
      await downloads.save({ filename: name, data });
      return 'ok';
    }
    const file = new File([data], name, { type: mime });
    // No computador, baixar é melhor que a folha de compartilhamento.
    if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return 'ok';
    }
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'ok';
  } catch (e) {
    return cancelled(e) || (e as { code?: string })?.code === 'declined' ? 'cancelado' : 'falhou';
  }
}
