---
name: dependencies-timemanager
description: Die Sonderfälle der Dependencies im time-manager - TypeScript 7 neben TypeScript 6 für typescript-eslint, Freigaben der Install-Skripte (allowScripts), der Override für esbuild in drizzle-kit, Node 24 über .nvmrc mit @types/node und die offenen Updates (TypeScript 7.1, Node 26, drizzle 1.0). Ergänzt den Skill dependencies. Verwenden, wenn der User im time-manager Dependencies prüfen oder aktualisieren möchte, bei Lücken aus npm audit und bei Warnungen von npm install.
---

# Dependencies im time-manager

Lade zuerst den Skill `dependencies`. Hier steht nur, was im time-manager zusätzlich gilt. Schritt 1 beginnt mit
dem Abschnitt „Offen“ unten.

## TypeScript 7 neben TypeScript 6

TypeScript 7 hat keine JavaScript-API, typescript-eslint braucht aber die API von TypeScript 6 und bricht mit 7
ab. Deshalb laufen beide nebeneinander, wie es die Ankündigung von TypeScript 7 beschreibt („Running side-by-side
with TypeScript 6.0“):

```json
"@typescript/native": "npm:typescript@^7.0.2",
"typescript": "npm:@typescript/typescript6@^6.0.2",
```

- `tsc` ist TypeScript 7 und läuft in `npm run tsc` und `npm run build`.
- `typescript` ist die API von TypeScript 6 für typescript-eslint und die IDE. Das Programm dazu heißt `tsc6`.
- `npm install` warnt mit „ERESOLVE overriding peer dependency“: `@typescript-eslint/typescript-estree` erwartet
  optional `@typescript/native` ab 7.1 für ein experimentelles Backend. Die Warnung ist harmlos, unsere
  ESLint-Konfiguration nutzt keine Typinformationen.

## Install-Skripte (`allowScripts` in `package.json`)

| Paket | Entscheidung | Grund |
|---|---|---|
| `ffmpeg-static` (über `agent-shot`) | erlaubt, nur 5.3.0 | Das Skript lädt die Binärdatei von ffmpeg. Ohne sie fehlt `shot` nach einer Neuinstallation ffmpeg. |
| `esbuild` | abgelehnt | Die Binärdatei kommt aus dem Paket der Plattform (`@esbuild/darwin-arm64`), das Skript prüft sie nur. |
| `simple-git-hooks` | abgelehnt | Den Hook richtet schon `"prepare": "simple-git-hooks"` ein. Er liegt in `.git/hooks/` und bleibt bei einer Neuinstallation erhalten. Fehlt er: `npx simple-git-hooks`. |
| `fsevents` | abgelehnt | Das Skript würde mit node-gyp bauen, `fsevents.node` liegt dem Paket aber fertig bei. |

Kommt eine neue Version von `ffmpeg-static`, fragt npm erneut. Freigeben, wenn das Skript weiter nur ffmpeg lädt.

## Overrides

| Override | Grund | Entfällt, wenn |
|---|---|---|
| `"@esbuild-kit/core-utils": {"esbuild": "^0.25.12"}` | `drizzle-kit` 0.31 deklariert `@esbuild-kit/esm-loader`, importiert es aber nicht. Darunter hängt esbuild 0.18 mit GHSA-67mh-4wv8-2f99. | `drizzle-kit` die Dependency nicht mehr hat (ab 1.0) |

## Node und `@types/node`

- `.nvmrc` enthält `24`. Netlify nimmt die Version für den Build, die Functions übernehmen sie (`nodejs24.x`).
- `@types/node` bleibt deshalb bei `^24`.
- Lokal läuft Node 26 von Homebrew ohne Versionsmanager, `netlify dev` führt die Functions damit aus. Unterschiede
  zur Produktion fangen `tsc` mit `@types/node` 24 und die Deploy-Vorschau ab.
- Welche Version die Functions wirklich haben, zeigt der Deploy:
  `npx netlify api listSiteDeploys --data '{"site_id":"<id>","per_page":1}'`, dort das Feld `r` in
  `available_functions` (die Site-ID zeigt `npx netlify status`).

## Stichproben nach einem Update

- drizzle: `npx drizzle-kit check` (braucht die lokale Datenbank, `npm run db:up`)
- TypeScript: `npx tsc -v` und `npx tsc6 -v`
- Install-Skripte: `npm install-scripts ls` meldet kein Paket.
- Größe beim Start: siehe „Ladezeit beim Start“ in `performance-timemanager`

## Offen

Stand 14.12.2026.

- **TypeScript 7.1:** Wenn die stabile Version erscheint, `@typescript/native` auf `npm:typescript@^7.1.0`
  heben. Die ERESOLVE-Warnung verschwindet dann. Der RC wurde getestet und lief, bewusst nicht genommen.
- **Node 26:** `.nvmrc` und `@types/node` gemeinsam auf 26, in einem eigenen PR mit Deploy-Vorschau. Vorher
  prüfen, ob Netlify `nodejs26.x` für Functions anbietet.
- **drizzle 1.0** (`drizzle-orm` und `drizzle-kit` 1.0, heute RC):
  - beide gemeinsam heben, `drizzle-kit` 1.0 verlangt `drizzle-orm` ab 1.0
  - Relational Queries an die neue Version anpassen
  - `drizzle-zod` geht in `drizzle-orm` auf: Importe umstellen und `drizzle-zod` entfernen
  - den Override für esbuild entfernen (siehe „Overrides“) und `npm audit` erneut prüfen
  - Migrationen mit `npm run db:generate` prüfen: Es darf keine neue Migration entstehen
- **`cn` 0.5 und `agent-shot` 0.3:** noch nicht angesehen.
