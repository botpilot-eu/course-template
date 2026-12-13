/*
 * Slug utilities: random combination of a color and a fruit (e.g. greenberry)
 * from a list of ten each. Stored in localStorage under 'spur-slug'.
 *
 * Lived in the host app (src/platform/slug.ts) until the platform split, which
 * made runtime/spur.ts import out of the app it observes — the one thing this
 * folder's README promises it never does. It belongs here: the key is
 * 'spur-slug', and session naming is spur's own concern.
 */

export const FARBEN = ['green', 'red', 'blue', 'gold', 'pink', 'mint', 'ruby', 'plum', 'teal', 'jade'] as const;
export const FRUECHTE = [
  'berry',
  'apple',
  'banana',
  'peach',
  'cherry',
  'mango',
  'melon',
  'lemon',
  'grape',
  'fig',
  'kiwi',
  'lime',
  'pear',
  'orange',
  'papaya',
  'guava',
  'apricot',
  'lychee',
  'coconut',
  'plum',
] as const;

const SLUG_SPEICHER_SCHLUESSEL = 'spur-slug';

export function generiereSlug(): string {
  const farbe = FARBEN[Math.floor(Math.random() * FARBEN.length)];
  const frucht = FRUECHTE[Math.floor(Math.random() * FRUECHTE.length)];
  return `${farbe}${frucht}`;
}

export function holeSlug(): string {
  if (typeof localStorage === 'undefined') return 'greenberry';
  let slug = localStorage.getItem(SLUG_SPEICHER_SCHLUESSEL);
  if (!slug) {
    slug = generiereSlug();
    localStorage.setItem(SLUG_SPEICHER_SCHLUESSEL, slug);
  }
  return slug;
}

export function wechsleSlug(): string {
  const neu = generiereSlug();
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SLUG_SPEICHER_SCHLUESSEL, neu);
  }
  return neu;
}

export function formatierteDatumZeit(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

export function generiereSitzungsName(slug?: string): string {
  const s = slug || holeSlug();
  return `${s}_${formatierteDatumZeit()}`;
}

/*
 * Dateiname für Download/Upload einer Sitzung: mit eigenem Namen
 * "<id>_<name>.json" (Name auf Dateisystem-taugliche Zeichen reduziert),
 * ohne Namen wie bisher schlicht "<id>.json".
 */
export function dateiName(session: { id: string; name?: string }): string {
  if (!session.name) return `${session.id}.json`;
  const sicher = session.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  return sicher ? `${session.id}_${sicher}.json` : `${session.id}.json`;
}
