---
name: action-bar-configurable
description: Der User wählt selbst, welche Aktionen die Action-Bar in welcher Reihenfolge zeigt, aus allen Aktionen der Anwendung, darunter Stempeln und Industriezeit. Die Auswahl gilt je Gerät (localStorage); was nicht in die Breite passt, steht in einem Menü hinter „…“.
type: change
changes: action-bar, user-settings
epics: navigation, einstellungen
state: resolved
---

# Action-Bar selbst einrichten

„Der User legt fest, welche Aktionen er in der Action-Bar mit einem Tipp erreicht.“

Heute zeigt die Action-Bar vier fest hinterlegte Aktionen (Heute, Woche, Einstellungen, Abmelden, siehe
`../use-case/action-bar.md`). Wer vor allem stempelt, den Monatsbericht braucht oder zwischen Industriezeit und
Stunden umschaltet, muss dafür erst ein Menü öffnen. Der User soll deshalb selbst wählen, welche Aktionen in welcher
Reihenfolge in der Leiste stehen. Was sinnvoll ist, entscheidet er selbst, die Auswahl ist nicht eingeschränkt.

Beschreibung der geänderten Use Cases: `../use-case/action-bar.md`, `../use-case/user-settings.md`.

## Verhalten

### Katalog der Aktionen

1. **Alle Aktionen sind wählbar**, in vier Gruppen. Die Reihenfolge innerhalb einer Gruppe ist die Reihenfolge
   beim Auswählen.

   | Gruppe         | Aktionen                                                                             |
   |----------------|--------------------------------------------------------------------------------------|
   | Reports        | Dashboard, Report, Heute, Woche, Monat, Jahr, Überstunden                            |
   | Zeiterfassung  | Stempeln, Urlaube, Krankmeldungen, Feiertage, Projekte                               |
   | Konto          | Einstellungen, Industriezeit, Passkeys, Agent-Zugang, Passwort ändern, Version, Abmelden |
   | Administration | Administration, Einstellungen, Benutzer verwalten, Feiertage, Agent-Zugänge, Backups |

2. **Administration nur mit Rolle.** Die Gruppe Administration sieht nur ein User mit der Rolle Administrator.
   Verliert er die Rolle, fallen diese Aktionen ohne Meldung aus der Leiste. In der Auswahl bleiben sie gespeichert,
   bekommt er die Rolle zurück, sind sie wieder da.
3. **Jedes Icon kommt nur einmal vor**, weil die Leiste nur Icons zeigt. Neue Icons bekommen: Einstellungen
   (Administration), Feiertage (Administration), Agent-Zugänge (Administration) und Passwort ändern. Die Menüs und
   das Admin-Dashboard zeigen dieselben neuen Icons. Welche Icons, wird beim Umsetzen gewählt (`lucide-react`).
4. **Die Aktionen verhalten sich wie im Menü:** Links öffnen die Seite, die aktuelle Seite ist hinterlegt wie bisher.
   Passwort ändern und Version öffnen denselben Dialog wie im Avatar-Menü. Abmelden fragt wie bisher nach.
5. **Stempeln** zeigt den Zustand aus `useStampTime`:
   - ausgestempelt: Icon für Kommen (`LogIn`), Tooltip „Kommen“. Ein Klick fragt „Kommen um 08:12?“ und bietet die
     Wahl des Projekts an, vorbelegt mit „Kein Projekt“.
   - eingestempelt: Icon für Gehen (`LogOut`), Tooltip „Gehen“. Ein Klick fragt „Gehen um 17:03?“.
   - Fehlt das Gehen zu einem Kommen eines früheren Tages (Regel 4 in `../use-case/time-stamp.md`): Tooltip
     „Gehen nachtragen“, ein Klick öffnet den Tagesbericht. Gestempelt wird nicht.
   - Gestempelt wird erst nach der Bestätigung, wie auf der Stempelkarte (Regeln, Optimistic Write, Meldungen).
     Die Nachfrage schützt vor Fehltipps am Bildschirmrand.
6. **Industriezeit** ist ein Schalter ohne Nachfrage. Ist sie an, ist der Button hinterlegt (`aria-pressed`). Er
   schaltet dieselbe Einstellung um wie das Häkchen im Avatar-Menü (`useIndustrialTime`).

### Leiste

7. **Auswahl und Reihenfolge** bestimmt der User. Die Leiste zeigt die gewählten Aktionen in dieser Reihenfolge.
   Mindestens eine Aktion ist gewählt.
8. **Ohne eigene Auswahl** gilt die heutige: Heute, Woche, Einstellungen, Abmelden.
9. **Was nicht passt, kommt ins Menü.** Jeder Button braucht 44 px Breite. Passen nicht alle gewählten Aktionen
   in die Breite des Bildschirms, zeigt die Leiste so viele, wie passen, und auf dem letzten Platz einen Button
   „Weitere Aktionen“ (`Ellipsis`). Er öffnet ein Dropdown nach oben mit den übrigen Aktionen in der Reihenfolge der
   Auswahl, jede mit Icon und Text, ohne Gruppen. Stempeln, Industriezeit und Abmelden verhalten sich dort wie in der
   Leiste. Ändert sich die Breite (Drehen, Fenster), wird neu verteilt. Eine feste Obergrenze gibt es nicht.
10. **Gespeichert wird im localStorage**, je User und Gerät, mit einem eigenen Schlüssel wie bei der Industriezeit
    (`time-manager:action-bar:<userId>`). Gespeichert werden die IDs der Aktionen. Unbekannte IDs (z. B. nach einem
    Update) werden ignoriert. Bleibt danach keine Aktion übrig, gilt die Standard-Auswahl. Ohne localStorage gilt die
    Auswahl bis zum Neuladen.
11. **Die Einstellung `Action Bar`** (ein/aus) bleibt und blendet die Leiste weiterhin aus.

### Einrichten auf `/user/settings`

12. **Eigener Abschnitt „Action-Bar“** unter der Tabelle der Einstellungen:
    - oben die gewählten Aktionen in ihrer Reihenfolge, jede mit Icon und Text, Pfeil hoch, Pfeil runter und
      „Entfernen“. Bei der einzigen Aktion ist „Entfernen“ gesperrt, beim ersten Eintrag „hoch“, beim letzten
      „runter“.
    - darunter die übrigen Aktionen nach Gruppen, jede mit „Hinzufügen“. Hinzugefügt wird am Ende.
    - ein Hinweis, ab welcher Aktion auf diesem Gerät der Button „Weitere Aktionen“ erscheint, z. B. „Auf diesem
      Bildschirm passen 7 Aktionen, ab ‚Projekte‘ stehen sie im Menü ‚Weitere Aktionen‘.“
    - die Buttons „Rückgängig“ und „Zurücksetzen“.
13. **Jede Änderung gilt sofort**, es gibt kein „Speichern“. Die Leiste unten ist die Vorschau. Pfeile statt
    Drag & Drop: per Tastatur und Touch bedienbar, keine neue Dependency.
14. **Zurücksetzen** stellt die Standard-Auswahl her (Regel 8). Das ist eine Änderung wie jede andere.
15. **Rückgängig** stellt den Zustand beim Öffnen der Seite wieder her, in einem Schritt: die Auswahl und den Wert der
    Einstellung `Action Bar`, falls eine Änderung sie eingeschaltet hat (Regel 16). Es betrifft nur die Action-Bar,
    nicht die anderen Einstellungen. Ohne Änderung seit dem Öffnen ist der Button gesperrt. Nach dem Neuladen gilt der
    neue Stand als Zustand beim Öffnen.
16. **Eine Änderung schaltet die Action-Bar ein.** Ist `Action Bar` aus, setzt jede Änderung der Auswahl (Hinzufügen,
    Entfernen, Verschieben, Zurücksetzen) den Wert auf „Ja“, mit derselben Mutation wie die Tabelle
    (`useAddUserSetting`). Die Tabelle zeigt sofort „Ja“. Ist sie schon an, wird nichts geschrieben. Solange sie aus
    ist, steht über dem Abschnitt: „Die Action-Bar ist ausgeschaltet. Sie wird eingeschaltet, sobald du etwas
    änderst.“
17. **Schlägt das Einschalten fehl,** bleibt die Auswahl gespeichert, sie betrifft nur das Gerät. Ein Toast meldet
    „Action-Bar konnte nicht eingeschaltet werden“, die Leiste bleibt aus.

## Umsetzung

| Baustein | Datei | Änderung |
|----------|-------|----------|
| Katalog | neu in `../../src/application/` (Ort nach Skill `ui-modules`), z. B. `application/action-bar/action-catalog.ts` | Alle Aktionen mit ID, Gruppe, Titel, Icon und Art (`link`, `confirm`, `stamp`, `toggle`, `dialog`). Die Links kommen aus `NAVIGATION_ITEMS` (`../../src/application/navigation/nav-items.ts`), nicht neu definiert. Dazu Stempeln, Industriezeit, Passwort ändern, Version, Abmelden. Die Standard-Auswahl steht hier. |
| Icons | `../../src/application/navigation/nav-items.ts`, `../../src/features/dashboard/actions/admin-dashboard-actions.ts`, `../../src/features/users/components/user-dropdown.tsx` | Eigene Icons für die Varianten der Administration und Passwort ändern (Regel 3) |
| Speicher | neu, z. B. `../../src/lib/use-action-bar-selection.ts` | Liest und schreibt die Auswahl im localStorage wie `../../src/lib/use-time-format.ts` (`useSyncExternalStore`, Fallback ohne localStorage, Umschalten in anderem Tab). Gemeinsames mit `use-time-format.ts` herausziehen statt kopieren (Skill `clean-code`). |
| Service | `../../src/application/action-bar/` oder `shared/` (Skill `shared-modules`) | Reine Funktionen: Auswahl aus gespeicherten IDs (unbekannte und nicht erlaubte ignorieren, leer → Standard), Verschieben, Entfernen (nicht die letzte), Aufteilen in Leiste und Menü nach der Breite (44 px je Button). |
| Leiste | `../../src/application/layout/action-bar.tsx` | Zeigt die Auswahl statt `userDashboardActions`, misst die Breite (`ResizeObserver`), zeigt „Weitere Aktionen“ mit `DropdownMenu`. Stempeln mit `useStampTime` und Nachfrage (Projekt wie in `stamp-card.tsx`, gemeinsamen Teil nicht kopieren). Industriezeit mit `useIndustrialTime`. Passwort ändern und Version mit `PasswordChangeDialog` und `VersionDialog`. |
| Use Case | neu in `../../src/features/user-settings/use-cases/`, z. B. `use-configure-action-bar.ts` | Auswahl ändern, Zustand beim Öffnen merken, Rückgängig, Zurücksetzen, `Action Bar` einschalten über `useAddUserSetting` |
| Komponente | neu in `../../src/features/user-settings/components/`, z. B. `action-bar-settings.tsx`; `user-settings-page.tsx` | Abschnitt „Action-Bar“ unter der Tabelle (Regel 12) |
| Rolle | `useIsAdmin` (`../../src/lib/user-context.ts`) | Filtert die Gruppe Administration in Auswahl und Leiste |

Hinweise:

- Dashboard und Menüs zeigen weiter ihre festen Einträge. Sie auf den Katalog umzustellen ist ein eigener Change.
- `userDashboardActions` bleibt für das User Dashboard. Der Kommentar „Fest vorgegeben, bis der User die Aktionen
  selbst auswählen kann“ wird angepasst.
- Keine Änderung am Server, an der Datenbank und am MCP-Server.
- Dateien in `../../src/components/ui/` werden nicht geändert.

Geändert wird nach dem Skill `architecture`, zuerst `~/.claude/skills/architecture/use-case.md` lesen. Neue
Dateien nach den Skills `ui-modules` und `ui-styling`.

## Fertig, wenn

- [ ] **Service-Tests:** gespeicherte IDs → Auswahl (unbekannte ignoriert, Administration ohne Rolle gefiltert,
  leer → Standard); Verschieben am Anfang und Ende; die letzte Aktion lässt sich nicht entfernen; Aufteilen: bei
  320 px und 10 Aktionen stehen die ersten 6 in der Leiste und der Rest im Menü, wenn alle passen, gibt es kein Menü.
- [ ] **Komponenten-Test** `../../src/tests/action-bar.test.tsx`:
  - Ohne gespeicherte Auswahl zeigt die Leiste Heute, Woche, Einstellungen, Abmelden.
  - Mit gespeicherter Auswahl zeigt sie diese Aktionen in dieser Reihenfolge.
  - Passen nicht alle, zeigt „Weitere Aktionen“ den Rest.
  - Stempeln zeigt „Kommen“, fragt nach und bucht erst nach der Bestätigung, danach „Gehen“. Fehlt ein Gehen von
    früher, führt ein Klick zum Tagesbericht.
  - Industriezeit schaltet um, `aria-pressed` folgt.
  - Ohne Rolle Administrator fehlen Aktionen der Administration.
- [ ] **Komponenten-Test** `../../src/features/user-settings/components/user-settings.test.tsx`:
  - Hinzufügen, Verschieben und Entfernen ändern die Leiste sofort.
  - Die letzte Aktion lässt sich nicht entfernen.
  - Zurücksetzen stellt die Standard-Auswahl her.
  - Rückgängig stellt den Zustand beim Öffnen her und ist ohne Änderung gesperrt.
  - Bei `Action Bar = Nein` steht der Hinweis, die erste Änderung setzt „Ja“, Rückgängig setzt wieder „Nein“.
- [ ] Mit `shot` geprüft: Leiste bei 375 px mit 4 und mit 10 Aktionen, offenes Menü „Weitere Aktionen“, Abschnitt
  auf der Einstellungsseite.
- [ ] Die geänderten Use Cases beschreiben den neuen Stand: `action-bar.md` (Aktionen nicht mehr fest, Katalog,
  Menü, Konfiguration), `user-settings.md` (Abschnitt Action-Bar).
- [ ] Typprüfung, Lint, Format und `npm run test:run` laufen durch.
- [ ] `state` steht auf `resolved`.
