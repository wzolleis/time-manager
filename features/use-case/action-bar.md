---
name: action-bar
description: Die Action-Bar ist eine Leiste mit Buttons am unteren Bildschirmrand. Der User führt darüber Aktionen direkt aus. Welche Aktionen in welcher Reihenfolge, wählt er selbst auf der Einstellungsseite, je Gerät. Sie lässt sich in den Einstellungen ausblenden.
type: story
epics: navigation
state: resolved
---

# Warum gibt es eine Action-Bar
Der User kann eine Aktion sofort durch einen Klick auf einen Button ausführen
und muss nicht erst ein Menü öffnen. Das ist vor allem für mobile Geräte gedacht.

# Was ist die Action-Bar
Die Action-Bar ist eine Leiste mit Buttons. Die Buttons zeigen nur ein Icon, keinen Text.
Wenn der User einen Button anklickt, wird eine Aktion ausgeführt, die analog zu den Navigations-Menü-Items funktioniert.
Siehe api-user-pfade und navigation-refactoring-1.

- **Position:** ganz unten, sticky. Die Leiste bleibt beim Scrollen am unteren Rand stehen und nimmt die ganze
  Bildschirmbreite ein.
- **Platz für den Inhalt:** Die Leiste verdeckt kein Seitenende. Der Inhalt bekommt unten so viel Abstand wie die
  Leiste hoch ist, dazu den Abstand des Geräts (`env(safe-area-inset-bottom)`, z. B. am iPhone).
- **Buttons:** wie `IconButton` (`../../src/components/buttons/icon-button.tsx`), auf Touch-Geräten 44x44 px.
  Der Name der Aktion steht als Tooltip (`title`) und als `aria-label` am Button. Auf Geräten ohne Hover reicht das.
- **Hervorhebung:** Der Link zur aktuellen Seite und ein eingeschalteter Schalter (Industriezeit) sind farbig
  hinterlegt.
- Die Leiste gibt es nur für angemeldete User.

# Welche Aktionen stehen in der Action-Bar
Der User wählt die Aktionen und ihre Reihenfolge selbst (siehe Konfiguration). Was sinnvoll ist, entscheidet er,
die Auswahl ist nicht eingeschränkt. Zur Wahl stehen alle Aktionen der Anwendung, in Gruppen:

| Gruppe         | Aktionen                                                                             |
|----------------|--------------------------------------------------------------------------------------|
| Reports        | Dashboard, Report, Heute, Woche, Monat, Jahr, Überstunden                            |
| Zeiterfassung  | Stempeln, Urlaube, Krankmeldungen, Feiertage, Projekte                               |
| Konto          | Einstellungen, Industriezeit, Passkeys, Agent-Zugang, Passwort ändern, Version, Abmelden |
| Administration | Administration, Einstellungen, Benutzer verwalten, Feiertage, Agent-Zugänge, Backups |

- Die Gruppe Administration gibt es nur mit der Rolle Administrator. Ohne die Rolle fallen diese Aktionen ohne
  Meldung aus der Leiste, gespeichert bleiben sie. Bekommt der User die Rolle zurück, sind sie wieder da.
- Jedes Icon kommt nur einmal vor, weil die Leiste nur Icons zeigt. Einstellungen und Feiertage der Administration
  heißen in der Leiste „Einstellungen (Administration)“ und „Feiertage (Administration)“.
- Ohne eigene Auswahl zeigt die Leiste: Heute, Woche, Einstellungen, Abmelden.

## Was nicht in die Breite passt
Jeder Button braucht 44 px. Passen nicht alle gewählten Aktionen in die Breite des Bildschirms, zeigt die Leiste so
viele, wie passen, und auf dem letzten Platz den Button „Weitere Aktionen“ (`Ellipsis`). Er öffnet nach oben ein Menü
mit den übrigen Aktionen in der Reihenfolge der Auswahl, mit Icon und Text. Ändert sich die Breite (Drehen, Fenster),
wird neu verteilt. Eine feste Obergrenze gibt es nicht, weil die Auswahl je Gerät gilt und dort die Breite entscheidet.

# Was passiert wenn der User auf einen Button klickt ?
Die Aktion wird genauso ausgeführt, als wenn er sie über das Menü bzw. das Dashboard ausführt.
Darum können auch nur bereits existierende Aktionen in der Action-Bar hinterlegt werden.

- Die Links sind echte Links (`<Link>` von TanStack Router).
- „Abmelden“ fragt wie auf dem Dashboard erst nach („Abmelden?“) und meldet dann mit `useLogout` ab.
- „Passwort ändern“ und „Version“ öffnen denselben Dialog wie im Avatar-Menü.
- **Industriezeit** schaltet ohne Nachfrage um, wie das Häkchen im Avatar-Menü (`industriezeit.md`).
- **Stempeln** zeigt, was als Nächstes dran ist: „Kommen“ (`Timer`) oder „Gehen“ (`TimerOff`). Nicht `LogIn` und
  `LogOut`: Sie sehen aus wie Abmelden. Ein Klick fragt nach, z. B. „Kommen um 08:12?“, beim Kommen mit der Wahl des Projekts. Gestempelt
  wird erst nach der Bestätigung, wie auf der Stempelkarte (`time-stamp.md`): Am Bildschirmrand tippt man leicht aus
  Versehen. Fehlt das Gehen zu einem früheren Tag, heißt der Button „Gehen nachtragen“ und öffnet den Tagesbericht.

# Konfiguration
Die Leiste ein- und ausblenden: Einstellung `Action Bar` (siehe user-settings.md und user-setting-action-bar.md).
Per Default ist die Action-Bar sichtbar. Die Leiste erscheint erst, wenn die Einstellungen geladen sind. So blitzt
sie bei einem User, der sie ausgeschaltet hat, nicht kurz auf.

Die Auswahl richtet der User auf `/user/settings` im Abschnitt „Action-Bar“ ein:

- oben die gewählten Aktionen mit „Nach oben“, „Nach unten“ und „Entfernen“. Die letzte Aktion lässt sich nicht
  entfernen, ausgeblendet wird über die Einstellung `Action Bar`.
- darunter die übrigen Aktionen nach Gruppen, mit „Hinzufügen“ (am Ende der Auswahl).
- ein Hinweis, wie viele Aktionen auf diesem Bildschirm passen und ab welcher das Menü „Weitere Aktionen“ beginnt.
- **Jede Änderung gilt sofort**, ohne „Speichern“. Die Leiste unten ist die Vorschau.
- **Zurücksetzen** stellt die Standard-Auswahl her.
- **Rückgängig** stellt in einem Schritt den Zustand beim Öffnen der Seite her, auch die Einstellung `Action Bar`.
  Ohne Änderung ist es gesperrt.
- **Ist die Action-Bar aus,** schaltet die erste Änderung sie ein, sonst sähe der User seine Änderung nicht. Bis
  dahin steht ein Hinweis über dem Abschnitt. Schlägt das Einschalten fehl, bleibt die Auswahl gespeichert, ein
  Toast meldet den Fehler.

Die Auswahl steht im localStorage (`time-manager:action-bar:<userId>`), je User und Gerät: Auf dem iPhone passen
weniger Aktionen als am Desktop.

# Umsetzung
Eigene Komponenten auf Basis von shadcn. Dateien in `../../src/components/ui/` werden nicht geändert.

- **Katalog:** `../../src/application/navigation/action-bar-items.ts`. Die Links kommen aus `NAVIGATION_ITEMS`,
  dazu die Aktionen ohne Seite. Dort auch die Standard-Auswahl und welche Aktionen der User sehen darf.
- **Auswahl:** `../../src/lib/action-bar-selection.ts` speichert die IDs (`createUserStorage` aus
  `../../src/lib/user-storage.ts`, wie die Industriezeit) und teilt sie nach der Breite auf Leiste und Menü auf.
- **Icons:** die Aktionen ohne Seite in `ACTION_ICONS` (`../../src/application/navigation/action-icons.ts`), die
  Seiten in `NAVIGATION_ITEMS`. Leiste, Avatar-Menü und Dashboard nehmen sie von dort.
- **Leiste:** `BottomBar` (`../../src/components/page/bottom-bar.tsx`), aktive Buttons hinterlegt `IconButton` und
  `IconLink` mit `showActive`. `../../src/application/layout/action-bar.tsx` mit `ActionBarContainer` (Einstellung, Platz unten) und
  `action-bar-entry.tsx` (eine Aktion als Button oder Menüeintrag). Stempeln fragt mit `StampConfirmDialog`
  (`../../src/features/reports/components/`) nach.
- **Einrichten:** Use Case `useConfigureActionBar` und Komponente `action-bar-settings.tsx` in
  `../../src/features/user-settings/`.
- Tests: `../../src/tests/action-bar.test.tsx`, `../../src/features/user-settings/components/user-settings.test.tsx`,
  `action-bar-items.test.ts` und `action-bar-selection.test.ts` neben den Dateien.

# Wann ist das Feature umgesetzt ?
- Ohne eigenen Wert ist die Leiste sichtbar, mit `Action Bar = false` nicht. Solange die Einstellungen laden, ist
  sie nicht zu sehen.
- Ohne eigene Auswahl zeigt sie Heute, Woche, Einstellungen, Abmelden, mit eigener Auswahl diese in ihrer
  Reihenfolge. Aktionen der Administration nur mit der Rolle.
- Was nicht passt, steht im Menü „Weitere Aktionen“.
- „Abmelden“ und „Stempeln“ fragen nach, Industriezeit schaltet sofort um.
- Hinzufügen, Verschieben, Entfernen, Zurücksetzen und Rückgängig auf der Einstellungsseite wirken sofort auf die
  Leiste.
- Jeder Button hat ein `aria-label`.

Erweitert mit dem Change `../changes/action-bar-configurable.md`.
