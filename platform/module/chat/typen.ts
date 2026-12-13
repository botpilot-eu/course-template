/*
 * Gemeinsame Typen für chat/. Nachricht folgt bewusst der OpenAI-Form
 * ({role, content}), damit sie ohne Umbau in den Request-Body passt.
 */
export type Rolle = 'system' | 'user' | 'assistant';

export type Nachricht = {
  rolle: Rolle;
  inhalt: string;
};

export type Zugangsdaten = {
  key: string;
  url: string;
  model?: string;
  api?: string;
};

export class ChatFehler extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ChatFehler';
  }
}
