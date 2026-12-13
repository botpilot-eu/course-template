/*
 * renameSession(): setzt Session.name, ohne die id anzufassen — die id
 * steht in jedem SpurEvent.session und muss stabil bleiben, auch für die
 * gerade aktive Sitzung, die vor dem ersten Flush noch keine eigene Zeile
 * im Sitzungsspeicher hat (siehe runtime/spur.ts's renameSession).
 */
import { describe, expect, it } from 'vitest';
import { startSpur, type Spur } from '@modul/spur/runtime/spur';
import { memoryStore } from '@modul/spur/runtime/store';
import type { Catalog } from '@modul/spur/types';

function catalog(overrides: Partial<Catalog> = {}): Catalog {
  return {
    spur: 1,
    app: 'test',
    storage: { db: 'test', maxEvents: 1000 },
    collect: { clicks: true, inputs: false, errors: false, unknown: false, device: false, labels: false },
    limits: { depth: 12, textLength: 60, batch: 100, batchMs: 5000, debounceMs: 25, probeMs: 1000, errorKinds: 20 },
    context: [],
    events: [{ id: 'btn', description: 'x', selector: '#btn', text: false, data: {}, attrs: {} }],
    build: 'test',
    checksum: 'test',
    ...overrides,
  };
}

describe('renameSession', () => {
  it('gibt der aktiven Sitzung (noch keine eigene Zeile) einen Namen, ohne die id zu ändern', async () => {
    const store = memoryStore(1000);
    const spur: Spur = startSpur(catalog(), { store });
    const id = spur.status().session;

    await spur.renameSession(id, 'Meine erste Sitzung');

    const sessions = await spur.sessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].id).toBe(id);
    expect(sessions[0].name).toBe('Meine erste Sitzung');
    expect(spur.status().session).toBe(id);
  });

  it('benennt eine bereits gespeicherte, nicht-aktive Sitzung um', async () => {
    const store = memoryStore(1000);
    const spur: Spur = startSpur(catalog(), { store });
    const erste = spur.status().session;
    spur.record('btn');
    await spur.flush();

    const zweite = await spur.newSession('zweite-sitzung');
    expect(zweite).toBe('zweite-sitzung');

    await spur.renameSession(erste, 'Alte Sitzung');

    const sessions = await spur.sessions();
    const alt = sessions.find((s) => s.id === erste);
    expect(alt?.name).toBe('Alte Sitzung');
    expect(spur.status().session).toBe('zweite-sitzung'); // unverändert von der aktiven
  });

  it('Ereignisse bleiben der Sitzung über ihre id zugeordnet, auch nach dem Umbenennen', async () => {
    const store = memoryStore(1000);
    const spur: Spur = startSpur(catalog(), { store });
    const id = spur.status().session;
    spur.record('btn');
    await spur.flush();

    await spur.renameSession(id, 'Mit Ereignissen');

    const events = await spur.read({ session: id });
    expect(events).toHaveLength(1);
    expect(events[0].session).toBe(id);

    const exportiert = await spur.buildExport({ session: id });
    expect(exportiert.sessions[0].id).toBe(id);
    expect(exportiert.sessions[0].name).toBe('Mit Ereignissen');
  });

  it('eine leere Eingabe nimmt den Anhang zurück, statt einen leeren Namen zu speichern', async () => {
    const store = memoryStore(1000);
    const spur: Spur = startSpur(catalog(), { store });
    const id = spur.status().session;

    await spur.renameSession(id, 'Anhang');
    await spur.renameSession(id, '   ');

    const sessions = await spur.sessions();
    expect(sessions[0].id).toBe(id);
    expect(sessions[0].name).toBeUndefined();
  });

  it('eine neue Sitzung ist sofort aktiv und sofort im SitzungsSpeicher sichtbar', async () => {
    const store = memoryStore(1000);
    const spur: Spur = startSpur(catalog(), { store });
    spur.record('btn');
    await spur.flush();

    const neue = await spur.newSession();

    expect(spur.status().session).toBe(neue);
    const sessions = await spur.sessions();
    expect(sessions.some((s) => s.id === neue)).toBe(true);
  });
});
