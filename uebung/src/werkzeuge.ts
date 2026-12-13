/*
 * Welche Werkzeuge diese App anbietet. Jedes ist ein Symbol in der Kopfzeile
 * und ein Abschnitt im Einstellungsdialog; `rang` legt die Reihenfolge fest.
 *
 *   spur       5  Datenspende — zeichnet Klicks lokal auf; die Lernenden
 *                 können die Aufzeichnung per Knopf hochladen (src/konfig.ts)
 *   feedback  10  Sprechblase — Notizen an beliebige Stellen heften
 *                 (braucht spur: die Notizen landen in der Aufzeichnung)
 *   vertonung 20  Mikrofon — Lernende präsentieren die Übung (Ton, Mauszeiger,
 *                 Klicks) und geben ein Zip ab, das Dozierende abspielen
 *                 (Mikrofon nur auf localhost oder über HTTPS)
 *   chat      30  Chatblase — Rückfragen an ein Sprachmodell, freigeschaltet
 *                 über Kurskennwort oder eigenen API-Schlüssel in den
 *                 Einstellungen; Kontext kommt je Übung aus
 *                 content/de/<uebung>/chatsystem.md
 *
 * Ein Werkzeug abschalten: seinen Import und seine registriereWerkzeug-Zeile
 * löschen. Wer spur entfernt, entfernt feedback mit, dazu den Import
 * './spur' — und die zugehörigen datenspende-/feedback-Texte dürfen trotzdem
 * in texte.yaml bleiben.
 */
import './konfig';
import { registriereWerkzeug } from '@platform/werkzeuge/registry';
import './spur';
import { spurWerkzeug } from '@modul/spur/werkzeug';
import { feedbackWerkzeug } from '@modul/feedback/werkzeug';
import { vertonungWerkzeug } from '@modul/vertonung/werkzeug';
import { chatWerkzeug } from '@modul/chat/werkzeug';

registriereWerkzeug(spurWerkzeug);
registriereWerkzeug(feedbackWerkzeug);
registriereWerkzeug(vertonungWerkzeug);
registriereWerkzeug(chatWerkzeug);
