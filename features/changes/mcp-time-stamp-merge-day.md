---
name: mcp-time-stamp-merge-day
description: Der MCP-Server bekommt das Tool merge_time_entry_day. Es fasst die Buchungen eines Tages zu zwei Buchungspaaren zusammen wie die Aktion „Zusammenfassen“ im Tagesbericht, mit einer Vorschau, die nichts speichert.
type: change
changes: mcp-enable, time-stamp
epics: mcp, zeiterfassung
state: resolved
---

# Tag über MCP zusammenfassen

„Der User fasst über einen Agent die Buchungen eines Tages zu zwei Buchungspaaren zusammen.“

Beispiele:

- „Fass meine Buchungen von gestern zusammen.“
- „Mach aus dem 04.12. zwei Blöcke mit einer Pause.“
- „Räum den Montag auf, da sind zu viele kleine Pausen drin.“

Das Zusammenfassen gibt es in der UI (`time-stamp-merge-day.md`, Abschnitt „Zusammenfassen“ in
`../use-case/time-stamp.md`). Über MCP müsste der Agent heute alle Buchungen des Tages löschen und vier neue
nachtragen und dabei Pause, 6 h am Stück und 10 h selbst berechnen. `merge_time_entry_day` macht das in einem
Aufruf mit denselben Regeln wie die UI.

## Tool

| Tool                   | Eingabe                | Ergebnis                                                        | Entspricht             | Hinweis (Annotation) |
|------------------------|------------------------|-----------------------------------------------------------------|------------------------|----------------------|
| `merge_time_entry_day` | `day`, `preview?`      | die neuen Buchungen, Arbeitszeit, Pause und Hinweise            | `useMergeTimeEntryDay` | destructive          |

- `day`: Tag `JJJJ-MM-TT` (`DaySchema`).
- `preview`: `true` berechnet nur und speichert nichts, Standard `false`. Die UI zeigt die Vorschau im Dialog und
  speichert erst nach der Bestätigung. Der Agent bekommt dieselbe Möglichkeit: erst `preview: true`, dem User das
  Ergebnis zeigen, nach seiner Zustimmung ohne `preview` aufrufen. Rückgängig machen gibt es nicht.

Beschreibung des Tools für den Agent:
„Fasst die Buchungen eines Tages zu zwei Buchungspaaren mit einer Pause dazwischen zusammen. Beginn und Arbeitszeit
bleiben, über 10 h wird der Rest verworfen. Die Pause liegt dort, wo die längste Pause des Tages beginnt, ist
mindestens die Pflichtpause (über 6 h 30 min, über 9 h 45 min) und kein Paar ist länger als 6 h. Ist die Pause zu
kurz, rückt das Ende nach hinten. Geht nur ab drei Buchungspaaren, ohne offenes Kommen und wenn alle Kommen
dasselbe Projekt oder keines haben, sonst scheitert der Aufruf und nichts wird geändert; dann die Meldung dem User
zeigen. Die alten Buchungen werden gelöscht, rückgängig machen geht nicht: Erst mit preview: true aufrufen, das
Ergebnis dem User zeigen und erst nach seiner Zustimmung ohne preview speichern. day immer als JJJJ-MM-TT.“

## Ergebnis

Wie bei `add_time_entry_day` ein Text für den User und ein strukturiertes Ergebnis für den Agent.

**Text:**

```text
Zusammengefasst am Mo., 01.06.: 08:00–11:45, 12:30–15:00 (6 Std 15 Min Arbeit, 45 Min Pause).
<Hinweise, z. B. „Pause auf 30 Min verlängert.“ und „Ende verschiebt sich um 20 Min auf 17:20 Uhr.“>
<Hinweis an einem Krankheitstag>
```

Bei `preview: true` beginnt der Text mit „Vorschau, nichts gespeichert:“ statt „Zusammengefasst“.

**Strukturiert:**

| Feld               | Inhalt                                                                          |
|--------------------|---------------------------------------------------------------------------------|
| `saved`            | `false` bei `preview: true`, sonst `true`                                       |
| `entries[]`        | die neuen Buchungen nach Zeit, je `EntrySchema`; in der Vorschau ohne `id`      |
| `workMinutes`      | Arbeitszeit danach                                                              |
| `pauseMinutes`     | Pause zwischen den Paaren                                                       |
| `extendedMinutes`  | um so viel wurde die Pause verlängert, sonst 0                                  |
| `discardedMinutes` | so viel Arbeitszeit über 10 h wurde verworfen, sonst 0                          |
| `notices[]`        | die Hinweise wie im Dialog (verlängerte Pause, verworfene Zeit, neues Ende)     |
| `sickNotice`       | Hinweis, wenn der Tag ein Krankheitstag ist, sonst `null`                       |

## Regeln

1. **Dieselben Regeln wie die UI.** Das Tool ruft den Store auf: `mergeDay` zum Speichern, für die Vorschau
   dieselbe Prüfung ohne Schreiben. Beide prüfen mit `checkMergeDay` und rechnen mit `planMergeDay` (Regel 1 in
   `../boundaries/mcp-enable.md`).
2. **Dieselben Hinweise wie die UI.** Die Texte zu verlängerter Pause, verworfener Zeit und neuem Ende stehen einmal
   in `../../shared/time-rules.ts` (`mergeDayNotices`) und gelten für Dialog und Tool.
3. **Alles oder nichts.** Scheitert eine Regel, ändert das Tool nichts und liefert die Meldung als Tool-Fehler
   (`isError`, Regel 4 in `../boundaries/mcp-enable.md`).
4. **Nur eigene Daten.** Zusammengefasst wird für den User des API-Tokens, das Tool hat keine `userId`.
5. **Krankheitstage** wie bei `add_time_entry_day`: erlaubt, das Ergebnis enthält den Hinweis.

## Umsetzung

| Baustein   | Datei                                                         | Änderung |
|------------|---------------------------------------------------------------|----------|
| Service    | `../../shared/time-rules.ts`                                  | `mergeDayNotices(plan, format)`: die Hinweise als Text |
| Komponente | `../../src/features/reports/components/time-entry-merge-dialog.tsx` | Hinweise aus `mergeDayNotices` |
| Store      | `../../netlify/functions/lib/time-entries-store.ts`           | `previewMergeDay(userId, day)`, `mergeDay` liefert zusätzlich den Plan |
| MCP-Tool   | `../../netlify/functions/lib/mcp-tools/time-entries.ts`       | `merge_time_entry_day` |
| Tests      | `../../shared/time-rules.test.ts`                             | `mergeDayNotices` |
| Tests      | `../../scripts/api-walkthrough.sh`                            | Vorschau ändert nichts, Zusammenfassen, gesperrter Tag als Tool-Fehler |
| Beschreibung | `../boundaries/mcp-enable.md`                               | Zeile in der Tabelle der Tools, Beispiel |

## Fertig, wenn

- [ ] Ein Agent fasst einen Tag mit `merge_time_entry_day` zusammen, mit denselben Regeln und Hinweisen wie die UI.
- [ ] `preview: true` zeigt das Ergebnis und ändert nichts.
- [ ] Gesperrte Fälle liefern die Meldung als Tool-Fehler.
- [ ] `mcp-enable.md` nennt das Tool.
- [ ] `state` steht auf `resolved`.
