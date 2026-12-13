/*
 * Markdown-Rendering der Plattform. Eingebettetes HTML ist erlaubt
 * (die „Ausnahme"-Regel der Spec) — z. B. <h3 data-nr="…"> im Buch
 * oder <dl>-Glossare.
 *
 * Fett und kursiv, die (normalisiert) im Glossar stehen, bekommen eine
 * Dreieck-Marke mit Hintbox. In der Hintbox selbst ist die Marke aus
 * (sonst würde **Perplexity** in der Erklärung erneut öffnen).
 */
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { Fragment, useContext, type ReactNode } from 'react';
import { inhalt } from '../inhalt/lade';
import { normalisiereBegriff } from '../inhalt/glossar';
import { GlossarAktiv, GlossarMarke } from './GlossarMarke';

function textAus(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textAus).join('');
  if (typeof node === 'object' && node !== null && 'props' in node) {
    return textAus((node as { props?: { children?: ReactNode } }).props?.children);
  }
  return '';
}

function Betonung({ Tag, children }: { Tag: 'strong' | 'em'; children?: ReactNode }) {
  const aktiv = useContext(GlossarAktiv);
  const text = textAus(children);
  const erklaerung = aktiv ? inhalt.glossar[normalisiereBegriff(text)] : undefined;
  if (!erklaerung) return <Tag>{children}</Tag>;
  return (
    <GlossarAktiv.Provider value={false}>
      <Tag>
        {children}
        <GlossarMarke begriff={text} erklaerung={erklaerung} />
      </Tag>
    </GlossarAktiv.Provider>
  );
}

const betonung = {
  strong: ({ children }: { children?: ReactNode }) => <Betonung Tag="strong">{children}</Betonung>,
  em: ({ children }: { children?: ReactNode }) => <Betonung Tag="em">{children}</Betonung>,
};

export function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]} components={betonung}>
      {text}
    </ReactMarkdown>
  );
}

/* Einzeiliges Markdown ohne umschließendes <p> — für Merksätze, Auftragstexte usw. */
export function MarkdownZeile({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw]}
      components={{
        ...betonung,
        p: ({ children }) => <Fragment>{children}</Fragment>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
