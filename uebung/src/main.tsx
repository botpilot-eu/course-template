/*
 * Einstieg dieser App. Alles, was diesen Kurs von einem anderen auf
 * derselben Plattform unterscheidet, steht hier oder in den Modulen, die
 * von hier hereinkommen:
 *
 *   ./konfig      Sprache, Speicherpräfix, Themen (hell/dunkel, Vorgabe hell)
 *   ./inhalt      der Content-Baum (content/de)
 *   ./bloecke     die Custom-Bausteine (custom/<uebungsdir>/index.ts)
 *   ./werkzeuge   welche Werkzeuge angeboten werden (spur, feedback,
 *                 vertonung, chat)
 *   ./styles      die Gestaltung: Plattformstile, Leitfarben der Übungen,
 *                 Fachfarben der Sortierbretter
 *
 * Die Reihenfolge der Importe ist nicht beliebig: die Konfiguration muss
 * vor allem anderen stehen, danach Inhalt, Bausteine und Werkzeuge, und
 * erst dann darf startPlattform() zum ersten Mal rendern.
 */
import './konfig';
import { startPlattform } from '@platform/start';
import './inhalt';
import './bloecke';
import './werkzeuge';
import '@platform/styles/fonts.css';
import '@platform/styles/tokens.css';
import './styles/leitfarben.css';
import '@platform/styles/platform.css';
import './styles/fach.css';

startPlattform();
