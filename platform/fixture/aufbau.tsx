/*
 * Der Aufbau für die Tests der Plattform — dasselbe, was eine App in ihrem
 * Einstieg tut (vgl. modern/src/{konfig,inhalt,bloecke}.ts), nur mit einem
 * winzigen Content-Baum unter fixture/content.
 *
 * Damit prüfen die Rahmen-Tests die Plattform gegen ihren eigenen Vertrag
 * statt gegen die Übungsserie A–F. Wer einen t()-Aufruf hinzufügt, merkt
 * hier sofort, dass der Schlüssel in texte.yaml fehlt.
 *
 * Ein Test importiert diese Datei als Erstes:
 *   import '../fixture/aufbau';
 */
import { konfiguriere } from '@platform/konfig';
import { uebernimmSprachKonfiguration } from '@platform/sprache';
import { setzeInhalt } from '@platform/inhalt/lade';
import { setzeBloecke, type BlockKomponente } from '@platform/bloecke/blockRegistry';
import { nutzeStation, nutzeTabWert } from '@platform/zustand/StationContext';

konfiguriere({
  sprachen: ['de'],
  namen: { de: 'Deutsch' },
  kurz: { de: 'de' },
  htmlLang: { de: 'de' },
  start: 'de',
  inhaltsWurzel: 'content',
  speicherPraefix: 'fixture-',
});
uebernimmSprachKonfiguration();

setzeInhalt(
  import.meta.glob('@inhalt/**/*.yaml', { eager: true, import: 'default' }),
  import.meta.glob('@inhalt/**/*.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
);

/*
 * Ein Custom-Baustein, wie ihn eine Übung mitbringt: er liest params, teilt
 * seinen Wert über nutzeTabWert() und meldet ein Signal über nutzeStation().
 * Mehr braucht die Plattform von einer Übung nicht zu wissen.
 */
function ProbeRegler({ params }: { params: Record<string, unknown> }) {
  const { melde } = nutzeStation();
  const [wert, setzWert] = nutzeTabWert('probe-wert', Number(params.start ?? 0));
  return (
    <label className="grp">
      Probe
      <input
        type="range"
        min="0"
        max="10"
        value={wert}
        onChange={(e) => {
          const neu = Number(e.target.value);
          setzWert(neu);
          if (neu > 5) melde('geregelt');
        }}
      />
      <span className="wert">{wert}</span>
    </label>
  );
}

const bloecke: Record<string, BlockKomponente> = { 'probe/regler': ProbeRegler };

setzeBloecke({ beispiel: bloecke });
