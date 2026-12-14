export interface CollectionItem {
  id: number;
  mediaType: 'anime' | 'manga';
  title: string;
  cover: string;
  addedAt: number;
}

export interface CustomCollection {
  id: string;
  name: string;
  updatedAt: number;
  items: CollectionItem[];
}

const COLLECTIONS_KEY = 'loft_custom_collections_v1';
const NOTES_KEY = 'loft_personal_notes_v1';

export function loadCollections(): CustomCollection[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c): c is CustomCollection =>
          Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string')
      )
      .map((c) => ({
        id: c.id,
        name: c.name.trim().slice(0, 48),
        updatedAt: Number(c.updatedAt) || Date.now(),
        items: Array.isArray(c.items)
          ? c.items.filter(
              (item): item is CollectionItem =>
                Boolean(
                  item &&
                    typeof item === 'object' &&
                    typeof item.id === 'number' &&
                    (item.mediaType === 'anime' || item.mediaType === 'manga')
                )
            )
          : []
      }));
  } catch {
    return [];
  }
}

function saveCollections(list: CustomCollection[]) {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:collections-updated'));
  }
}

export function createCollection(name: string): CustomCollection | null {
  const clean = name.trim().slice(0, 48);
  if (!clean) return null;
  const list = loadCollections();
  const created: CustomCollection = {
    id: `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    updatedAt: Date.now(),
    items: []
  };
  saveCollections([created, ...list]);
  return created;
}

export function renameCollection(colId: string, nextName: string) {
  const clean = nextName.trim().slice(0, 48);
  if (!clean) return;
  const list = loadCollections().map((c) =>
    c.id === colId ? { ...c, name: clean, updatedAt: Date.now() } : c
  );
  saveCollections(list);
}

export function deleteCollection(colId: string) {
  const list = loadCollections().filter((c) => c.id !== colId);
  saveCollections(list);
}

export function toggleCollectionItem(
  colId: string,
  item: Omit<CollectionItem, 'addedAt'>
): boolean {
  let added = false;
  const list = loadCollections().map((c) => {
    if (c.id !== colId) return c;
    const exists = c.items.some((x) => x.id === item.id && x.mediaType === item.mediaType);
    if (exists) {
      added = false;
      return {
        ...c,
        updatedAt: Date.now(),
        items: c.items.filter((x) => !(x.id === item.id && x.mediaType === item.mediaType))
      };
    }
    added = true;
    return {
      ...c,
      updatedAt: Date.now(),
      items: [{ ...item, addedAt: Date.now() }, ...c.items]
    };
  });
  saveCollections(list);
  return added;
}

export function loadPersonalNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function savePersonalNote(kind: 'anime' | 'manga', id: number, note: string) {
  const map = loadPersonalNotes();
  const key = `${kind}:${id}`;
  const clean = note.trim().slice(0, 280);
  if (!clean) delete map[key];
  else map[key] = clean;
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:notes-updated'));
  }
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

interface CompactSharedCollection {
  n: string;
  i: [number, 'a' | 'm', string, string][];
}

export function encodeCollectionShare(col: CustomCollection): string {
  const compact: CompactSharedCollection = {
    n: col.name.slice(0, 48),
    i: col.items.slice(0, 40).map((it) => [
      it.id,
      it.mediaType === 'manga' ? 'm' : 'a',
      it.title.slice(0, 90),
      it.cover.slice(0, 220)
    ])
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeCollectionShare(token: string): { name: string; items: Omit<CollectionItem, 'addedAt'>[] } | null {
  try {
    const raw = fromBase64Url(token.trim());
    const parsed = JSON.parse(raw) as Partial<CompactSharedCollection>;
    if (!parsed || typeof parsed.n !== 'string' || !Array.isArray(parsed.i)) return null;
    const name = parsed.n.trim().slice(0, 48);
    if (!name) return null;
    const items: Omit<CollectionItem, 'addedAt'>[] = [];
    for (const row of parsed.i) {
      if (!Array.isArray(row) || row.length < 3) continue;
      const id = Number(row[0]);
      if (!Number.isInteger(id) || id <= 0) continue;
      const mediaType: 'anime' | 'manga' = row[1] === 'm' ? 'manga' : 'anime';
      const title = typeof row[2] === 'string' && row[2].trim() ? row[2].trim().slice(0, 90) : `#${id}`;
      const cover = typeof row[3] === 'string' && /^https?:\/\//i.test(row[3]) ? row[3] : '';
      items.push({ id, mediaType, title, cover });
    }
    return { name, items };
  } catch {
    return null;
  }
}

export function importSharedCollection(shared: { name: string; items: Omit<CollectionItem, 'addedAt'>[] }): CustomCollection | null {
  const cleanName = shared.name.trim().slice(0, 48);
  if (!cleanName) return null;
  const list = loadCollections();
  const created: CustomCollection = {
    id: `col_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    updatedAt: Date.now(),
    items: shared.items.map((it) => ({ ...it, addedAt: Date.now() }))
  };
  saveCollections([created, ...list]);
  return created;
}

