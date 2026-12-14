---
name: time-stamp
description: Beschreibt die Use Cases zur Zeiterfassung. Der User stempelt Kommen und Gehen, ordnet beim Kommen ein Projekt zu, trägt vergessene Buchungen oder einen Zeitraum nach, ändert und löscht sie und fasst die Buchungen eines Tages zu zwei Paaren zusammen. Enthält die Regeln für die Abfolge von Kommen und Gehen (Buchungspaar am selben Tag, keine zwei gleichen Buchungen hintereinander).
type: story
epics: zeiterfassung
state: resolved
---

# Zeiterfassung

„Der User stempelt seine Arbeitszeit.“

Der User erfasst, wann er kommt und wann er geht. Beim Kommen kann er die folgende Arbeitszeit einem Projekt
zuordnen. Vergessene Buchungen trägt er nach, falsche ändert oder löscht er, einen Tag mit vielen kleinen Pausen
fasst er zusammen. Die Regeln für die Abfolge
gelten bei jeder dieser Aktionen und werden im Client und auf dem Server geprüft.

Der Use Case ist umgesetzt. Diese Beschreibung hält fest, wie er sich verhält, damit Änderungen daran die
Regeln nicht verletzen. Wo gestempelt wird und wie die Buchungen angezeigt werden, steht in
`today-report.md`. Code:

- Komponenten `../../src/features/reports/components/` (`stamp-card.tsx`, `time-entry-create-dialog.tsx`,
  `time-entry-actions.tsx`, `time-entry-delete.tsx`, `time-entry-merge-dialog.tsx`)
- Use Cases `../../src/features/reports/use-cases/`
- Services `../../shared/time-rules.ts`, Schema `../../shared/time-entry.ts`, Function
  `../../netlify/functions/time-entries.ts`, Store `../../netlify/functions/lib/time-entries-store.ts`

Geändert wird nach dem Skill `architecture`, zuerst
dessen `use-case.md` lesen.

## Begriffe

| Begriff        | Bedeutung                                                                                   | Im Code                         |
|----------------|---------------------------------------------------------------------------------------------|---------------------------------|
| Buchung        | Ein Zeitpunkt, zu dem der User kommt oder geht                                              | `TimeEntry`, `Booking`          |
| Kommen / Gehen | Typ einer Buchung                                                                           | `type: "kommen" \| "gehen"`     |
| Buchungspaar   | Ein Kommen und das darauf folgende Gehen, dazwischen liegt Arbeitszeit                      |                                 |
| Gegenstück     | Zum Kommen das folgende Gehen, zum Gehen das Kommen davor                                   | `findPartner`                   |
| Pause          | Zeit zwischen einem Gehen und dem nächsten Kommen am selben Tag                             | `buildPeriods`                  |
| Tag            | Kalendertag in der Zeitzone `Europe/Berlin`, als `JJJJ-MM-TT`                               | `localDay`                      |

## Use Cases

| Use Case                                   | Hook                 | Komponente                  |
|--------------------------------------------|----------------------|-----------------------------|
| Der User stempelt Kommen oder Gehen.       | `useStampTime`       | `StampCard`                 |
| Der User trägt eine Buchung nach.          | `useAddTimeEntry`    | `TimeEntryCreateDialog`     |
| Der User trägt einen Zeitraum nach.       | `useAddTimeEntryDay` | `TimeEntryCreateDialog`     |
| Der User ändert eine Buchung.              | `useChangeTimeEntry` | `EntryActions`              |
| Der User löscht eine Buchung.              | `useDeleteTimeEntry` | `TimeEntryDelete`           |
| Der User fasst die Buchungen eines Tages zusammen. | `useMergeTimeEntryDay` | `TimeEntryMergeDialog` |

### Stempeln

Gestempelt wird immer mit der aktuellen Zeit. Die letzte Buchung bestimmt, was als Nächstes dran ist:
nach einem Kommen ein Gehen, sonst ein Kommen. Beim Kommen wählt der User optional ein Projekt, beim Gehen
gibt es keine Auswahl. Fehlt zu einem Kommen eines früheren Tages das Gehen, kann der User nicht stempeln,
die Stempelkarte bietet stattdessen „Gehen nachtragen“ für diesen Tag an (Regel 4).

### Nachtragen

Der User trägt eine Buchung für einen beliebigen Tag nach und wählt Typ, Tag und Uhrzeit, beim Kommen auch
das Projekt. Für heute ist die aktuelle Uhrzeit vorbelegt. Die Abfolge wird schon während der Eingabe
geprüft, Speichern ist erst möglich, wenn sie stimmt.

### Zeitraum nachtragen

Statt eines Zeitstempels kann der User einen Zeitraum nachtragen (Modus „Zeitraum“). Er gibt Tag, Arbeitszeit und
optional Beginn und Projekt an, der Dialog zeigt die Buchungen und die eingeplante Pause, die daraus entstehen. Der
Server berechnet die Buchungen selbst (`planWorkDay`) und legt sie in einer Transaktion an, alle oder keine
(`createDay`). Dasselbe kann ein Agent mit dem MCP-Tool `add_time_entry_day` (`../boundaries/mcp-enable.md`).

**Arbeitszeit im Dialog:** vorbelegt mit dem, was zum Soll des Tages noch fehlt (Soll minus gebuchte Arbeitszeit).
Ist das Soll erreicht oder 0 (Wochenende, Feiertag, Urlaub, Krankheit), ist 1 h vorbelegt (`suggestedWorkMinutes`
in `../../shared/time-rules.ts`). Das Feld ist nie leer: Ein leeres Zeitfeld zeigt im Browser eine Uhrzeit, die
nicht gilt.

**Leerer Tag:** Der Beginn ist mit 08:00 vorbelegt (`WORK_DAY_START` in `../../shared/time-rules.ts`). Über 6 h
liegt die Pause nach 6 h Arbeit, mit Pause entstehen zwei Buchungspaare. Das MCP-Tool nimmt ohne Angabe 8 h
(`WORK_DAY_MINUTES`).

**Tag mit Buchungen:** Das neue Buchungspaar liegt nach dem letzten Gehen des Tages. Ohne Beginn so früh wie
möglich. Der Dialog zeigt im Feld „Beginn“ den frühesten Beginn (`earliestStart`). Er folgt der Arbeitszeit, bis der
User einen eigenen Beginn eingibt.

- **Kein offenes Kommen.** Ist die letzte Buchung des Tages ein Kommen, wird nichts gebucht.
- **Pflichtpause für den ganzen Tag:** Die Arbeitszeit des Tages mit der neuen bestimmt die Pause, bis 6 h keine,
  über 6 h bis 9 h 30 min, über 9 h 45 min (`breakMinutes`). Vorhandene Pausen und der Abstand zum letzten Gehen
  zählen, nur der fehlende Rest liegt vor dem neuen Kommen. Fehlt nichts, liegt es 1 min nach dem letzten Gehen
  (Regel 5).
- **Höchstens 6 h am Stück.** Eine neue Arbeitszeit über 6 h wird nach 6 h geteilt, die Pause dort ist der fehlende
  Rest, mindestens 15 min. Das neue Kommen liegt dann 1 min nach dem letzten Gehen, diese 1 min zählt hier nicht.
- Ein Beginn vor dem frühesten wird abgelehnt.

Für jeden Tag gilt:

- **Höchstens 10 h** Arbeitszeit am Tag, das letzte Gehen liegt am selben Tag (Regel 3).
- Das Projekt gilt für jedes neue Kommen (Regel 6). Geprüft wird mit `checkWorkDay`.
- Ein Zeitraum wird nur nach dem letzten Gehen gebucht, nicht in eine Lücke und nicht vor das erste Kommen.

### Ändern

Der User ändert die Uhrzeit einer Buchung und, bei einem Kommen, das Projekt. Typ und Tag bleiben
unverändert, ein anderer Typ würde die Abfolge zerstören (Regel 2). Wird die Uhrzeit nicht geändert, bleibt
die ursprüngliche Zeit mit Sekunden erhalten.

### Löschen

Der User löscht eine Buchung allein („Nur diese“) oder zusammen mit ihrem Gegenstück („Mit Gegenstück“),
egal an welchem Tag, auch heute. Er soll seine Daten bewusst frei korrigieren können, die einzige Grenze
ist, dass die Abfolge danach noch stimmt. Eine Option, die die Abfolge verletzen würde, ist gesperrt und der
Grund wird angezeigt.

### Zusammenfassen

Hat ein Tag mehr als zwei Buchungspaare (ein offenes Kommen zählt mit, `canMergeDay`), zeigt der Tagesbericht neben
„Buchung nachtragen“ die Aktion „Zusammenfassen“. Sie macht aus den Buchungen des Tages zwei Buchungspaare mit einer
Pause dazwischen. So wird ein Tag mit vielen kurzen Unterbrechungen lesbar, und die Pausenregeln sind auf einen
Blick erfüllt. Der Dialog zeigt die Paare vorher und nachher, Arbeitszeit, Pause und die Hinweise unten. Erst nach
„Zusammenfassen“ wird gespeichert. Rückgängig machen gibt es nicht, die Vorschau ersetzt es.

Der Server berechnet die neuen Buchungen selbst (`planMergeDay`), löscht die des Tages und legt die vier neuen in
einer Transaktion an (`mergeDay`). API: `POST /api/users/:userId/time-entries` mit `{"mergeDay": "JJJJ-MM-TT"}`,
Antwort die neuen Buchungen. Die neuen Buchungen stehen sofort im Bericht (Optimistic Write).

- **Arbeitszeit bleibt, höchstens 10 h.** Berichte, Soll und Überstunden ändern sich nicht. Über 10 h wird der Rest
  am Ende des zweiten Paares verworfen, wie beim Nachtragen. Der Dialog nennt die verworfene Zeit.
- **Beginn bleibt.** Das erste Kommen bleibt, wie es ist.
- **Ende bleibt, wenn die Pause reicht.** Die Pause zwischen den Paaren ist die Summe aller Pausen des Tages.
  Ist sie kürzer als die Pflichtpause (`breakMinutes`), wird sie auf die Pflichtpause verlängert und das Ende rückt
  nach hinten. Der Dialog nennt die Verlängerung und das neue Ende.
- **Lage der Pause.** Dort, wo heute die längste Pause beginnt (bei gleich langen die erste), damit z. B. die
  Mittagspause an ihrer Stelle bleibt. Wäre ein Paar dadurch länger als 6 h, wird die Pause verschoben.
- **Gesperrt** mit Grund (`checkMergeDay`): bei offenem Kommen, wenn das Ende auf den nächsten Tag fiele (Regel 3)
  und wenn die Kommen verschiedene Projekte haben, denn die Zuordnung der Arbeitszeit ginge verloren. Ein Kommen
  ohne Projekt zählt dabei wie ein eigenes Projekt. Bei einem gemeinsamen Projekt bekommen beide neuen Kommen es.
- Zusammengefasst wird immer ein ganzer Tag. Dasselbe kann ein Agent mit dem MCP-Tool `merge_time_entry_day`, mit
  `preview: true` zuerst als Vorschau (`../boundaries/mcp-enable.md`).

## Daten

| Feld        | Typ                       | Inhalt                                      |
|-------------|---------------------------|---------------------------------------------|
| `id`        | UUID                      |                                             |
| `userId`    | UUID                      | der User, dem die Buchung gehört            |
| `type`      | `"kommen"` \| `"gehen"`   |                                             |
| `bookedAt`  | Zeitpunkt (UTC)           | wann gekommen oder gegangen wurde           |
| `projectId` | UUID, optional            | nur bei einem Kommen, per Join geliefert    |

Tabelle `time_entries`, im Code `TimeEntry`. Das Projekt steht in der Zuordnungstabelle
`time_entry_projects`, höchstens ein Projekt pro Buchung. Weil nur ein Kommen ein Projekt hat, gilt das
Projekt für das ganze Buchungspaar.

## Regeln

1. **Erst Kommen.** Die erste Buchung eines Users ist ein Kommen.
2. **Abwechselnd.** Auf ein Kommen folgt ein Gehen und umgekehrt. Es gibt keine zwei gleichen Buchungen
   hintereinander (`checkSequence`).
3. **Buchungspaar am selben Tag.** Kommen und Gehen eines Paares liegen am selben Tag, ein Paar geht nicht
   über Mitternacht.
4. **Fehlendes Gehen zuerst nachtragen.** Hat der User an einem früheren Tag kein Gehen gebucht, trägt er
   es für diesen Tag nach, an jedem späteren Tag. Vorher kann er nicht stempeln (`findMissingGehen`).
5. **Keine zwei Buchungen zur selben Zeit.**
6. **Projekt nur beim Kommen.** Beim Gehen wird kein Projekt gespeichert, auch nicht beim Nachtragen oder
   Ändern. Die UI bietet die Auswahl beim Gehen nicht an, die API lehnt ein Gehen mit Projekt ab
   (`checkProject`).
7. **Pausen** ergeben sich aus Gehen und dem nächsten Kommen am selben Tag. Zwischen zwei Tagen gibt es
   keine Pause.
8. **Krankheitstage.** Buchungen an einem Krankheitstag sind möglich, die UI weist darauf hin, dass sie
   nicht zählen (`sick-leave.md`).
9. **Zugriff.** Jeder User sieht und ändert nur seine eigenen Buchungen, ein Administrator die aller User
   (`ensureAccess`).

## Beispiele

| Buchungen                                                   | Ergebnis                                         |
|-------------------------------------------------------------|--------------------------------------------------|
| Kommen 08:00, Gehen 12:00, Kommen 13:00, Gehen 17:00        | gültig, 8 h Arbeit, 12–13 Uhr Pause              |
| Kommen 08:00, Gehen 12:00, Kommen 13:00 (heute)             | gültig, die zweite Arbeitszeit läuft noch        |
| Gehen 08:00 als erste Buchung                               | Fehler: vorher fehlt ein Kommen (Regel 1)        |
| Kommen 08:00, Kommen 09:00                                  | Fehler: vorher fehlt ein Gehen (Regel 2)         |
| Kommen Mo 22:00, Gehen Di 01:00                             | Fehler: nicht am selben Tag (Regel 3)            |
| Kommen gestern 08:00, kein Gehen, heute stempeln            | nicht möglich, erst Gehen für gestern nachtragen |
| Kommen 08:00, Gehen 08:00                                   | Fehler: zwei Buchungen zur selben Zeit (Regel 5) |
| Aus 08–12, 13–17 nur Gehen 12:00 löschen                    | Fehler: Kommen 08:00 und Kommen 13:00 folgen aufeinander |
| Aus 08–12, 13–17 Gehen 12:00 mit Gegenstück löschen         | gültig, übrig bleibt 13–17                       |
| Zeitraum am leeren Tag ab 08:00, 6:00 h                     | Kommen 08:00, Gehen 14:00                        |
| Zeitraum am leeren Tag ab 08:00, 8:00 h                     | 08:00–14:00, 14:30–16:30                         |
| Zeitraum am leeren Tag ab 08:00, 10:00 h                    | 08:00–14:00, 14:45–18:45                         |
| Zeitraum am leeren Tag ab 08:00, 10:30 h                    | Fehler: mehr als 10 h                            |
| Zeitraum am leeren Tag ab 15:00, 10:00 h                    | Fehler: Gehen 01:45 am nächsten Tag (Regel 3)    |
| Aus 08–12, Zeitraum 1:00 h                                  | 12:01–13:01, keine Pause nötig                   |
| Aus 08–12, Zeitraum 3:00 h                                  | 12:30–15:30, 30 min Pause eingeplant             |
| Aus 08–12, Zeitraum 3:00 h ab 12:15                         | Fehler: Beginn frühestens um 12:30               |
| Aus 08–14, 14:30–16:30, Zeitraum 1:30 h                     | 16:45–18:15, 15 min der 45 min fehlen            |
| Aus 08–14, 14:30–16:30, Zeitraum 2:30 h                     | Fehler: mehr als 10 h am Tag                     |
| Aus 08–09, Zeitraum 8:00 h                                  | 09:01–15:01, 15:31–17:31                         |
| Kommen 08:00 offen, Zeitraum 2:00 h                         | Fehler: erst das Gehen buchen                    |
| 08–10, 10:15–12, 12:30–15, 15:10–17 zusammenfassen          | 08:00–11:45, 12:40–17:00, Pause dort, wo die längste begann |
| 07–09, 09:05–13:30, 13:35–14, 14:30–16 zusammenfassen       | 07:00–13:00, 13:40–16:00, kein Paar über 6 h     |
| 08–11, 11:05–14, 14:05–17 zusammenfassen                    | 08:00–11:00, 11:30–17:20, Pause verlängert       |
| 07–12, 12:30–15, 15:15–18 zusammenfassen                    | 07:00–12:00, 12:45–17:45, 15 min verworfen       |
| 15–20, 20:01–22, 22:01–23:55 zusammenfassen                 | gesperrt: Gehen 00:23 am nächsten Tag (Regel 3)  |
| Drei Paare mit Projekt A, A, B zusammenfassen               | gesperrt: verschiedene Projekte                  |
