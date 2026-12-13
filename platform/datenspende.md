
"spur" ist in Übung "modern" in den Settings verborgen. Wir machen ein transparentes Feature "Datenspende" daraus. 
Aufrufbar mit einem Icon neben Einstellungen, Chat usw.
Verwaltungsfenster, mit Kreuz schließbar.

Am Iconzustand ist erkennbar, ob die Aufzeichnung läuft. Ist standardmäßig gestartet.

Motto:
"Hilf, diese Übung zu verbessern. Sende deine Klickspur an uns."

Folgende Optionen:

## Anonymer Upload

mit dem generierten Benutzernamen und Dateinamen hochladen in folder "spur"

export function backendUpload(_token = 'bla', prefix: string, filename: string, folder: string, data: Blob)
{
    const url = "https://" + prefix + "botpilotfiles.s3.amazonaws.com/input/" + folder + "/" + filename
    const result = axios.put(url, data, {
        headers: {
            'Content-Type': data.type
        }
    })
    return result
}

## Download

Lade Datei herunter (wie bisher), sende an deinen Dozenten.

## Sitzung löschen

Lösche die aktuelle Sitzung, wenn sie nicht gut war

## neue Sitzung starten

beendet die aktuelle Sitzung, startet eine neue

## Ansehen

Zeige die aufgezeichneten Ereignisse in einer Liste.

## abspielen

spiele die Sitzung ab.

## benenne die Sitzung um

wähle einen Namen, damit du es wieder erkennst

## Aufzeichnung stoppen

es wird nichts weiter aufgezeichnet, keine Nachfragen mehr

## Aufzeichnung starten

es wird im Hintergrund aufgezeichnet.

## weiter

die Sitzung läuft einfach weiter


