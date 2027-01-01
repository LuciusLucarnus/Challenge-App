# SideQuest-Format für Duell

Duell nimmt Challenge-Vorlagen von SideQuest auf drei Wegen an: als JSON, als lesbaren Text und über einen Direktlink. Alles bleibt vor dem Speichern in einer Vorschau sichtbar und änderbar. Gespeichert wird erst, wenn der Nutzer in Duell auf "Challenge starten" oder "Als Entwurf speichern" tippt.

## JSON

Das JSON ist das verbindliche Format. `source` und `version` sind Pflicht. Unbekannte Felder ignoriert Duell stillschweigend.

| Feld | Typ | Pflicht | Bedeutung |
| --- | --- | --- | --- |
| `source` | Text | ja | Muss `sidequest` sein. Jeder andere Wert wird abgelehnt. |
| `version` | Zahl | ja | Muss `1` sein. Andere Versionen werden abgelehnt. |
| `questId` | Text | nein | Kennung der Quest, z. B. `camino-frances`. |
| `title` | Text | nein | Name der Quest. Ohne Titel markiert die Vorschau das Feld als "fehlt noch". |
| `durationDays` | ganze Zahl | nein | Dauer in Tagen, 1 bis 3650. |
| `tracking` | Text | nein | `counter`, `points`, `best` oder `checklist`. |
| `goal` | Zahl größer 0 | nein | Ziel. Gilt nur für `counter` und `best`. |
| `unit` | Text | nein | Einheit, z. B. `km`. Gilt nur für `counter` und `best`. |
| `tasks` | Liste aus Texten | nein | Aufgaben der Quest. Leere Einträge fallen weg. |
| `proof` | Text | nein | `none`, `optional` oder `required`. Ohne Angabe gilt `none`. |
| `language` | Text | nein | Sprache der Quest, z. B. `de` oder `en`. Duell wertet das Feld nicht aus. |

So bildet Duell die Tracker-Art ab:

| `tracking` | Challenge-Art | Zählen | Ziel und Einheit | `tasks` werden |
| --- | --- | --- | --- | --- |
| `counter` | Eigenes Ziel | Zähler, Summe | Ziel und Einheit übernommen | Startaufgaben |
| `points` | Punkte-Duell | Summe der Tagespunkte | entfallen | Tagesaufgaben |
| `best` | Eigenes Ziel | Bestwert | Ziel und Einheit übernommen | Startaufgaben |
| `checklist` | Eigenes Ziel | Checkliste | entfallen | Aufgaben der Checkliste |

Fehlen Felder oder sind Werte ungültig, bleibt die Vorschau offen und markiert die betroffenen Felder mit "fehlt noch". Bei einer fremden `source` oder einer anderen `version` zeigt Duell eine Fehlermeldung und speichert nichts.

Gültiges JSON-Beispiel:

```json
{
  "source": "sidequest",
  "version": 1,
  "questId": "camino-frances",
  "title": "Camino Francés",
  "durationDays": 90,
  "tracking": "counter",
  "goal": 800,
  "unit": "km",
  "tasks": ["Erste Etappe planen", "Schuhe einlaufen", "Startdatum festlegen"],
  "proof": "optional",
  "language": "de"
}
```

## Text

SideQuest kann dieselbe Vorlage als lesbaren Text ausgeben. Duell liest Zeilen der Form `Schlüssel: Wert`. Groß- und Kleinschreibung, Aufzählungszeichen und Fettschrift spielen keine Rolle. Unbekannte Zeilen ignoriert Duell.

| Schlüssel deutsch | Schlüssel englisch | Wert |
| --- | --- | --- |
| `Challenge` | `Title` | Name der Quest |
| `Dauer` | `Duration` | Ganze Tage, z. B. `90 Tage`, `90 days` oder `90` |
| `Tracker` | `Tracker` | `Zähler`/`Counter`, `Punkte`/`Points`, `Bestwert`/`Best` oder `Checkliste`/`Checklist`. Bei Zähler und Bestwert darf das Ziel direkt folgen: `Zähler, Ziel 800 km`. |
| `Ziel` | `Goal` | Ziel mit optionaler Einheit, z. B. `800 km` oder `20 Wörter`. Überschreibt ein eingebettetes Ziel. |
| `Aufgaben` | `Tasks` | Aufgaben, getrennt durch Semikolon |
| `Beweis` | `Proof` | `kein`/`none`, `optional` oder `Pflicht`/`required` |

Fehlt eine Zeile, bleibt das Feld leer und wird in der Vorschau als "fehlt noch" markiert. Eine Fehlermeldung erscheint nur, wenn keine einzige bekannte Zeile erkannt wird.

Gültiges Text-Beispiel:

```text
Challenge: Camino Francés
Dauer: 90 Tage
Tracker: Zähler, Ziel 800 km
Aufgaben: Erste Etappe planen; Schuhe einlaufen
Beweis: optional
```

## Direktlink

SideQuest kann Duell direkt mit einer Vorlage öffnen. Die Route heißt `/import` und erwartet den Parameter `data` mit Base64-kodiertem JSON aus dem Abschnitt oben. Base64 darf Standard oder URL-sicher sein, Auffüllzeichen mit `=` sind optional.

```
challengeapp://import?data=<Base64>
```

Im Web lautet derselbe Aufruf:

```
/import?data=<Base64>
```

Das URL-Schema `challengeapp` steht in `app.json` neben dem bestehenden Schema `duell`.

Enthält der Link kein gültiges Base64, kein JSON, eine fremde `source` oder eine falsche `version`, zeigt Duell eine ruhige Meldung und die leere Import-Seite. Es wird nichts gespeichert und die App stürzt nicht ab.

Gültiges Beispiel als Direktlink mit dem JSON von oben:

```text
challengeapp://import?data=eyJzb3VyY2UiOiJzaWRlcXVlc3QiLCJ2ZXJzaW9uIjoxLCJxdWVzdElkIjoiY2FtaW5vLWZyYW5jZXMiLCJ0aXRsZSI6IkNhbWlubyBGcmFuY8OpcyIsImR1cmF0aW9uRGF5cyI6OTAsInRyYWNraW5nIjoiY291bnRlciIsImdvYWwiOjgwMCwidW5pdCI6ImttIiwidGFza3MiOlsiRXJzdGUgRXRhcHBlIHBsYW5lbiIsIlNjaHVoZSBlaW5sYXVmZW4iLCJTdGFydGRhdHVtIGZlc3RsZWdlbiJdLCJwcm9vZiI6Im9wdGlvbmFsIiwibGFuZ3VhZ2UiOiJkZSJ9
```

Dasselbe Ziel auf dem Web, relativ zur Duell-Adresse:

```text
/import?data=eyJzb3VyY2UiOiJzaWRlcXVlc3QiLCJ2ZXJzaW9uIjoxLCJxdWVzdElkIjoiY2FtaW5vLWZyYW5jZXMiLCJ0aXRsZSI6IkNhbWlubyBGcmFuY8OpcyIsImR1cmF0aW9uRGF5cyI6OTAsInRyYWNraW5nIjoiY291bnRlciIsImdvYWwiOjgwMCwidW5pdCI6ImttIiwidGFza3MiOlsiRXJzdGUgRXRhcHBlIHBsYW5lbiIsIlNjaHVoZSBlaW5sYXVmZW4iLCJTdGFydGRhdHVtIGZlc3RsZWdlbiJdLCJwcm9vZiI6Im9wdGlvbmFsIiwibGFuZ3VhZ2UiOiJkZSJ9
```

Ein Aufruf in JavaScript:

```js
const payload = {
  source: 'sidequest',
  version: 1,
  questId: 'camino-frances',
  title: 'Camino Francés',
  durationDays: 90,
  tracking: 'counter',
  goal: 800,
  unit: 'km',
  tasks: ['Erste Etappe planen', 'Schuhe einlaufen', 'Startdatum festlegen'],
  proof: 'optional',
  language: 'de',
};
const bytes = new TextEncoder().encode(JSON.stringify(payload));
let binary = '';
for (const byte of bytes) binary += String.fromCharCode(byte);
const data = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const link = `challengeapp://import?data=${data}`;
```

## Hinweise für die Umsetzung in SideQuest

- `title` immer setzen. Ohne Titel bleibt die Vorschau unvollständig.
- `goal` und `unit` nur bei `counter` und `best` senden.
- `tasks` als Liste nicht leerer Texte senden. Bei `checklist` sind das die Aufgaben der Checkliste, bei `points` die Tagesaufgaben.
- `proof` immer auf `none`, `optional` oder `required` setzen.
- `language` mitsenden, auch wenn Duell es derzeit nicht auswertet.
- Größere Texte im Link URL-sicher kodieren, so wie im JavaScript-Beispiel.
