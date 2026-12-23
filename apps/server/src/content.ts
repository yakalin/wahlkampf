/**
 * Lädt und validiert Content-Bundles aus `<CONTENT_DIR>/<packId>.json`.
 * Ergebnisse werden im Speicher gecacht; fehlerhafte Bundles nie.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentBundleSchema, type ContentBundle } from '@wk/content-schema';

const PACK_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

export class ContentStore {
  private readonly cache = new Map<string, ContentBundle>();

  constructor(readonly contentDir: string) {}

  /** Liefert das Bundle oder `null`, wenn die Datei nicht existiert. */
  get(packId: string): ContentBundle | null {
    // Pack-IDs folgen dem Content-Schema; verhindert Pfad-Ausbrüche.
    if (!PACK_ID_RE.test(packId)) return null;
    const cached = this.cache.get(packId);
    if (cached) return cached;

    const file = join(this.contentDir, `${packId}.json`);
    let raw: string;
    try {
      raw = readFileSync(file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw new Error(`Content-Pack "${packId}" konnte nicht gelesen werden.`);
    }

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`Content-Pack "${packId}" enthält ungültiges JSON.`);
    }

    const result = ContentBundleSchema.safeParse(data);
    if (!result.success) {
      const first = result.error.issues[0];
      const where = first?.path.join('.') || 'Bundle';
      throw new Error(
        `Content-Pack "${packId}" ist ungültig (${where}${first ? `: ${first.message}` : ''}).`,
      );
    }
    this.cache.set(packId, result.data);
    return result.data;
  }
}
