/*
 * sendeSpur(): baut die Ziel-URL aus prefix/ordner zusammen (siehe
 * datenspende.md), sendet per PUT, wirft bei einer nicht-ok-Antwort statt
 * still zu verschlucken. Dazu: ohne konfig().datenspende zeigt das Fenster
 * gar keinen Senden-Knopf.
 */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { sendeSpur } from '@modul/spur/upload';
import { konfiguriere } from '@platform/konfig';
import { startSpur } from '@modul/spur/runtime/spur';
import { memoryStore } from '@modul/spur/runtime/store';
import { setzeSpur } from '@modul/spur/instanz';
import { DatenspendeFenster } from '@modul/spur/DatenspendeFenster';
import { t } from '@platform/texte';
import type { Catalog } from '@modul/spur/types';

/* Konfiguration + Fixture-Content, wie eine App es beim Einstieg tut —
 * ohne das wirft t() ("hilfe-…"/"datenspende-…") auf leerem inhalt. */
import '../fixture/aufbau';

function catalog(): Catalog {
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
  };
}

describe('sendeSpur', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('baut die URL aus prefix und ordner und sendet die Daten per PUT', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: 'OK' });
    vi.stubGlobal('fetch', fetchMock);

    const blob = new Blob(['{}'], { type: 'application/json' });
    await sendeSpur({ prefix: 'demo-', ordner: 'spur' }, 'greenberry_2026-01-01.json', blob);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://demo-botpilotfiles.s3.amazonaws.com/input/spur/greenberry_2026-01-01.json',
      expect.objectContaining({ method: 'PUT', body: blob })
    );
  });

  it('wirft bei einer nicht-ok-Antwort', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403, statusText: 'Forbidden' }));
    const blob = new Blob(['{}'], { type: 'application/json' });
    await expect(sendeSpur({ prefix: '', ordner: 'spur' }, 'x.json', blob)).rejects.toThrow(/403/);
  });

  it('mit leerem prefix bleibt der Bucket-Name unverändert', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: 'OK' });
    vi.stubGlobal('fetch', fetchMock);
    await sendeSpur({ prefix: '', ordner: 'spur/scorm' }, 'x.json', new Blob(['{}']));
    expect(fetchMock).toHaveBeenCalledWith(
      'https://botpilotfiles.s3.amazonaws.com/input/spur/scorm/x.json',
      expect.anything()
    );
  });
});

describe('DatenspendeFenster ohne Upload-Ziel', () => {
  afterEach(() => {
    cleanup();
  });

  it('zeigt keinen Senden-Knopf, wenn konfig().datenspende nicht gesetzt ist', () => {
    konfiguriere({}); // Vorgabe: kein datenspende-Ziel
    setzeSpur(startSpur(catalog(), { store: memoryStore(1000) }));

    render(<DatenspendeFenster zu={() => {}} />);
    expect(screen.queryByRole('button', { name: t('datenspende-senden') })).toBeNull();
  });

  it('zeigt den Senden-Knopf, sobald konfig().datenspende gesetzt ist', () => {
    konfiguriere({ datenspende: { prefix: '', ordner: 'spur' } });
    setzeSpur(startSpur(catalog(), { store: memoryStore(1000) }));

    render(<DatenspendeFenster zu={() => {}} />);
    expect(screen.getByRole('button', { name: t('datenspende-senden') })).toBeTruthy();
  });
});
