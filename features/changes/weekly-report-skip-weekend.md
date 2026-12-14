---
name: weekly-report-skip-weekend
description: Der Wochenbericht lässt Samstage und Sonntage ohne Buchungen weg, wenn die Einstellung „Wochenende überspringen“ gilt. Summen und Kopf zeigen weiter die ganze Woche.
type: change
changes: weekly-report, user-settings
epics: report, einstellungen
state: resolved
---

# Leeres Wochenende im Wochenbericht weglassen

„Der User sieht im Wochenbericht nur die Tage, an denen er gearbeitet hat oder hätte arbeiten sollen.“

Heute zeigt der Wochenbericht immer sieben Zeilen, Montag bis Sonntag (`../use-case/weekly-report.md`, Abschnitt
„Zeilen: eine pro Tag“). Wer nur an Werktagen arbeitet, sieht dort jede Woche zwei Zeilen mit „–“. Der
Tagesbericht überspringt solche Tage beim Blättern schon (`today-report-skip-weekend.md`). Der Wochenbericht
folgt derselben Einstellung.

Beschreibung der geänderten Use Cases: `../use-case/weekly-report.md`, `../use-case/user-settings.md`.

## Verhalten

1. **Dieselbe Einstellung** „Wochenende überspringen“ wie im Tagesbericht, keine neue. Gilt „Ja“ (eigener Wert
   oder Default), fehlen im Wochenbericht die leeren Wochenendtage. Gilt „Nein“, stehen wie bisher alle sieben
   Tage da.
2. **Leer** heißt wie im Tagesbericht: ein Samstag oder Sonntag ohne Buchung des Users. Jeder Tag zählt für sich,
   ist nur der Samstag gebucht, fehlt nur der Sonntag. Urlaub, Krankmeldung und Feiertag am Wochenende ändern
   daran nichts, sie haben dort kein Soll.
3. **Summen bleiben gleich.** Ein leerer Wochenendtag hat kein Soll, keine Arbeitszeit und keine Pausen, die
   Kennzahlen oben und die Summen ändern sich durch das Weglassen nicht.
4. **Der Kopf zeigt weiter die ganze Woche**, z. B. „KW 43/2026 · 19.10. – 25.10.“, auch wenn der Sonntag fehlt.
5. **Heute steht immer da,** auch als leerer Samstag oder Sonntag. Heute kann noch eine Buchung dazukommen.
6. **Solange Einstellungen oder Buchungen nicht geladen sind,** gilt der Default „Ja“ und das Wochenende als leer.
   Werden danach Buchungen am Wochenende geladen, erscheinen ihre Zeilen.
7. **Andere Berichte** (Monat, Jahr) ändern sich nicht.

## Daten

Die Beschreibung der Einstellung nennt danach beide Berichte. Neue Migration `0022_user_setting_skip_weekend_description.sql`
in `../../db/migrations/` (mit `npm run db:generate -- --custom`):

| Spalte        | Wert                                                                                             |
|---------------|--------------------------------------------------------------------------------------------------|
| `description` | `Samstage und Sonntage ohne Buchungen beim Blättern im Tagesbericht und im Wochenbericht überspringen` |

Das Schema und das Format der API ändern sich nicht, `buster` muss nicht erhöht werden.

## Umsetzung

| Baustein | Datei | Änderung |
|----------|-------|----------|
| Service | `../../shared/week.ts` | Die Regel „leerer Wochenendtag wird übersprungen“ steht an einer Stelle, `stepDay` und der Wochenbericht verwenden sie |
| Use Case | `useShowWeeklyReport` (`../../src/features/reports/use-cases/`) | Liefert nur die Zeilen der Tage, die nicht übersprungen werden (heute immer), dazu weiter den ersten und letzten Tag der Woche für den Kopf |
| Daten | `../../src/features/reports/use-report-data.ts` | Die Menge der gebuchten Tage und den Wert der Einstellung einmal berechnen, statt in Tages- und Wochenbericht getrennt |
| Komponente | `../../src/features/reports/components/report-weekly.tsx` | Der Kopf nimmt Anfang und Ende der Woche aus dem Use Case, nicht aus der ersten und letzten Zeile |

Geändert wird nach dem Skill `architecture`, zuerst `~/.claude/skills/architecture/use-case.md` lesen.

## Fertig, wenn

- [ ] **Service-Test** in `../../shared/week.test.ts`: leerer Samstag und Sonntag werden übersprungen, gebuchte
  nicht, ohne Einstellung nie.
- [ ] **Komponenten-Test** in `../../src/features/reports/components/report-weekly.test.tsx`: Ohne eigenen Wert
  zeigt die Woche fünf Zeilen, mit einer Buchung am Samstag sechs, mit dem Wert `false` sieben. Ist heute ein
  leerer Samstag, steht er trotzdem da. Der Kopf zeigt in allen Fällen Montag bis Sonntag.
- [ ] Die geänderten Use Cases beschreiben den neuen Stand: `weekly-report.md` (Zeilen), `user-settings.md`
  (Beschreibung der Einstellung).
- [ ] Typprüfung, Lint, Format und `npm run test:run` laufen durch.
- [ ] `state` steht auf `resolved`.
