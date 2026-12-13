/*
 * Übersicht — die Landing-Route mit der Kette A–F (aus uebersicht.yaml).
 * Portierte Übungen verlinken intern (#/A), noch nicht portierte auf die
 * alten Standalone-Seiten.
 */
import { inhalt } from '../inhalt/lade';
import { pfadZuUebung } from '../useHashRoute';
import { MarkdownZeile } from '../bloecke/Markdown';

export function Uebersicht() {
  const u = inhalt.uebersicht;
  return (
    <div className="uebersicht">
      {u.zurueck && (
        <a className="kurs-zurueck" href={u.zurueck.link}>
          {u.zurueck.text}
        </a>
      )}
      <div className="marke">{u.marke}</div>
      <h1>{u.titel}</h1>
      {u.leads.map((lead, i) => (
        <p className="lead" key={i}>
          <MarkdownZeile text={lead} />
        </p>
      ))}
      <ol className="kette">
        {u.kette.map((k) => (
          <li key={k.nr}>
            <a href={k.uebung !== undefined ? pfadZuUebung(k.uebung) : k.link}>
              <span className="nr">{k.nr}</span>
              <span className="t">
                <MarkdownZeile text={k.titel} />
              </span>
              <p className="q">
                <MarkdownZeile text={k.text} />
                <span className="teil">{k.teil}</span>
              </p>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
