---
name: today-report-skip-weekend
description: Beim Blättern mit den Pfeilen im Tagesbericht werden Samstage und Sonntage ohne Buchungen übersprungen. Eine neue Einstellung „Wochenende überspringen“ (boolean, Default true, sofort gültig) schaltet das ab.
type: change
changes: today-report, user-settings
epics: report, einstellungen
state: resolved
---

# Wochenende beim Blättern im Tagesbericht überspringen

„Der User blättert im Tagesbericht von Freitag direkt zum Montag, wenn er das Wochenende nicht sehen will.“

Heute blättern die Pfeile „Vorheriger Tag“ (←) und „Nächster Tag“ (→) im Tagesbericht immer um genau einen Tag
(`../use-case/today-report.md`, Abschnitt „Bedienung“). Wer nur an Werktagen arbeitet, muss am Wochenende zweimal
leere Tage durchklicken. Deshalb sollen die Pfeile Samstag und Sonntag überspringen, solange dort nichts gebucht
ist. Ein Wochenendtag mit Buchungen bleibt erreichbar. Wer das Überspringen nicht will, schaltet es mit einer
Einstellung ab.

Beschreibung des geänderten Use Case: `../use-case/today-report.md`, `../use-case/user-settings.md`.

## Verhalten

1. **Neue Einstellung** auf der Einstellungsseite (`/user/settings`), ohne Historie wie „Action Bar“
   (`user-setting-action-bar.md`):

   | Name                     | Typ     | Einheit | Default | gültig ab | Erlaubte Werte  | Beschreibung                                            |
   |--------------------------|---------|---------|---------|-----------|-----------------|---------------------------------------------------------|
   | Wochenende überspringen  | boolean | –       | true    | sofort    | `true`, `false` | Beim Blättern im Tagesbericht Samstage und Sonntage ohne Buchungen überspringen |

   Anzeige, Ändern und „Auf Default zurücksetzen“ wie bei „Action Bar“: eine Zeile, Wert „Ja“ oder „Nein“,
   bei „Default“ „Default (Ja)“.
2. **Wochenende** sind Samstag und Sonntag. Feiertage werden nicht übersprungen.
3. **Leer** ist ein Wochenendtag ohne Buchung des Users. Jeder Tag zählt für sich: Ist nur der Samstag gebucht,
   wird nur der Sonntag übersprungen. Urlaub, Krankmeldung und Feiertag ändern daran nichts.
4. **Gilt „Ja“** (eigener Wert oder Default), springen die Pfeile über leere Wochenendtage:
   - „Nächster Tag“ (→) springt auf den nächsten Tag, der kein leerer Wochenendtag ist. Ohne Buchungen am
     Wochenende geht es von Freitag, Samstag oder Sonntag auf Montag.
   - „Vorheriger Tag“ (←) springt auf den vorherigen Tag, der kein leerer Wochenendtag ist. Ohne Buchungen am
     Wochenende geht es von Montag, Samstag oder Sonntag auf Freitag.
   - Beispiel mit Buchung nur am Samstag: → geht von Freitag auf Samstag, vom Samstag auf Montag. ← geht von
     Montag auf Samstag.
5. **Gilt „Nein“,** blättern die Pfeile wie bisher um genau einen Tag.
6. **Nur die Pfeile** überspringen das Wochenende. Datumsfeld „Tag wählen“, Button „Heute“, Adresse und Links
   aus anderen Berichten zeigen weiterhin auch einen leeren Samstag oder Sonntag. Ist heute ein Samstag, zeigt
   „Heute“ den Samstag.
7. **Solange die Einstellungen nicht geladen sind,** gilt der Default (`true`). Solange die Buchungen nicht
   geladen sind, gelten Samstag und Sonntag als leer.
8. **Andere Berichte** (Woche, Monat, Jahr) ändern sich nicht.

## Daten

Neue Migration `0021_user_setting_skip_weekend.sql` in `../../db/migrations/` mit einer neuen Zeile in
`user_settings`. `type` `boolean` und `valid_from_unit` `immediately` gibt es seit „Action Bar“, das Schema
ändert sich nicht.

| Spalte            | Wert                                                              |
|-------------------|-------------------------------------------------------------------|
| `id`              | `fb26ccb5-8bec-4099-8670-4250353ff2cb`                            |
| `name`            | `Wochenende überspringen`                                         |
| `description`     | `Beim Blättern im Tagesbericht Samstage und Sonntage ohne Buchungen überspringen` |
| `type`            | `boolean`                                                         |
| `unit`            | `NULL`                                                            |
| `default_value`   | `true`                                                            |
| `valid_from_unit` | `immediately`                                                     |

Das Format von `GET /api/users/:id/settings` bleibt gleich, `buster` in `../../src/query-client.ts` muss nicht
erhöht werden.

## Umsetzung

| Baustein | Datei | Änderung |
|----------|-------|----------|
| Schema | `../../shared/user-setting.ts` | `SKIP_WEEKEND_SETTING_ID` und `DEFAULT_SKIP_WEEKEND = true` |
| Service | `../../shared/day-range.ts` oder eine neue Datei in `shared/` nach dem Skill `shared-modules` | Reine Funktion, die den vorherigen oder nächsten Tag liefert, mit und ohne Überspringen (Regel 3 bis 5). Welche Tage gebucht sind, bekommt sie als Parameter, als Menge der gebuchten Tage (`Set<Day>`). |
| Service | `../../shared/user-setting-rules.ts` | `checkSettingValue` erlaubt für „Wochenende überspringen“ nur `true`, `false` und „Default“, wie bei „Action Bar“. Der aktuelle Wert kommt aus `booleanSettingOf`. |
| Backend | `../../netlify/functions/lib/user-settings-store.ts` | Behandelt die Einstellung wie „Action Bar“ (ohne Historie, überschreibt den Wert). Prüfen, ob dort etwas fest auf `SHOW_ACTION_BAR_SETTING_ID` geht und stattdessen `valid_from_unit` gelten muss. |
| MCP | `../../netlify/functions/lib/mcp-tools/user-settings.ts` | `set_user_setting` kennt „Wochenende überspringen“ (sofort gültig, `true`/`false`) |
| Use Case | `useShowDailyReport` (`../../src/features/reports/use-cases/`) | Liefert den vorherigen und nächsten Tag für die Pfeile, abhängig von der Einstellung und den Buchungen, die er schon lädt (`useTimeEntries`, kein neuer Request) |
| Komponente | `../../src/features/reports/components/report-daily-edit.tsx` | Die Pfeile nutzen die Tage aus dem Use Case statt `addDays(day, ±1)` |

Hinweise:

- Welche Datei in `shared/` die Funktion für den Tag bekommt, entscheidet der Skill `shared-modules`. Bei Zweifel
  zurückfragen.
- Was heute fest auf „Action Bar“ geschrieben ist (Use Case der Einstellungen, Dialog, MCP), wird auf alle
  Einstellungen mit `boolean` und `immediately` verallgemeinert, nicht für die neue Einstellung kopiert
  (Skill `clean-code`).

Geändert wird nach dem Skill `architecture`, zuerst `~/.claude/skills/architecture/use-case.md` lesen. Neue
Dateien nach den Skills `ui-modules`, `shared-modules` und `backend-modules`.

## Fertig, wenn

- [ ] **Service-Test:** Mit Überspringen und leerem Wochenende geht → von Freitag auf Montag, von Samstag und
  Sonntag auf Montag, von Montag bis Donnerstag auf den Folgetag; ← von Montag auf Freitag, von Samstag und
  Sonntag auf Freitag. Mit Buchung nur am Samstag geht → von Freitag auf Samstag und vom Samstag auf Montag,
  ← von Montag auf Samstag. Mit Buchung nur am Sonntag geht → von Freitag auf Sonntag, ← von Montag auf Sonntag
  und vom Sonntag auf Freitag. Ohne Überspringen genau ein Tag in beide Richtungen.
- [ ] **Service-Test** in `../../shared/user-setting-rules.test.ts`: „Wochenende überspringen“ erlaubt `true`,
  `false` und „Default“, lehnt `ja` und `1` ab.
- [ ] **Komponenten-Test** in `../../src/features/reports/components/report-daily.test.tsx`: Ohne eigenen Wert
  führt → am Freitag auf den Montag, mit einer Buchung am Samstag auf den Samstag. Mit dem Wert `false` führt
  → am Freitag auf den Samstag.
- [ ] **Komponenten-Test** in `../../src/features/user-settings/components/user-settings.test.tsx`: Die Tabelle
  zeigt „Wochenende überspringen“ mit „Default (Ja)“, Ändern auf „Nein“ zeigt „Nein“.
- [ ] **MCP:** `set_user_setting` mit `name: "Wochenende überspringen"`, `value: false` speichert.
- [ ] `scripts/api-walkthrough.sh` gegen die Testdatenbank: Wert setzen, lesen, auf Default zurücksetzen.
- [ ] Die geänderten Use Cases beschreiben den neuen Stand: `today-report.md` (Bedienung, Pfeile),
  `user-settings.md` (Tabelle der Einstellungsmöglichkeiten, Einstellungen ohne Historie).
- [ ] Typprüfung, Lint, Format und `npm run test:run` laufen durch.
- [ ] `state` steht auf `resolved`.
