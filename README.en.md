# AIHome

[简体中文](README.md)

Before editing an agent’s instructions, find out which skills depend on them. AIHome scans the `AGENTS.md` and `SKILL.md` files in your local projects, puts them on a board, and draws the dependencies they declare.

<a name="getting-started--快速开始"></a>

## Getting started

Use the four bundled definitions to find the agent that **doc-writer** depends on. You’ll need Git, Node.js 22.22.2 or a later 22.x release, and npm. The browser demo requires no account or model API key.

```sh
git clone https://github.com/Justin-Ju-0413/aihome.git
cd aihome
npm ci
node -e "console.log(require('node:path').resolve('data/sample-agents'))"
npm run dev -- -p 3011
```

1. Open [AIHome on your machine](http://127.0.0.1:3011). On first launch, paste the absolute sample directory path printed by the command above into the setup wizard. Select **Next**, then **Preview scan**.
2. The preview should list two agents, **Code Assistant** and **Commit Helper**, and two skills, **doc-writer** and **test-runner**. Select **Save workspace** to see all four cards on the board.
3. Open **Graph** and find the connection between **doc-writer** and **Code Assistant**. The skill declares the same name under `depends-on`. On your next visit, the app opens the board directly. [Read the doc-writer definition](data/sample-agents/doc-writer/SKILL.md)

<a name="screenshots--演示"></a>

![The sample board shows Code Assistant, Commit Helper, doc-writer, and test-runner in the Default column](docs/screenshots/board.png)

*The four bundled definitions on the sample board. Try editing, moving, or deleting a card in this clone before adding your own projects.* [More screenshots](docs/screenshots)

<a name="features--功能"></a>

## What you can do in the workspace

| Task | Where to go |
| --- | --- |
| Understand how agents and skills fit together | Drag cards across groups or reorder them on `/board`. In `/graph`, inspect declared dependencies or connect nodes manually. Use `/agents` to search, filter by type, edit Markdown and skill metadata, or inspect related files. |
| Manage skills across projects | In `/settings`, choose scan paths and groups or export the configuration. Use `/health` to find unreadable directories and parsing errors. The skill registry is at `/skills`, and `/sync` lets you preview collecting or distributing skills across tool directories. [Skill sync guide](docs/superpowers/specs/2026-08-05-aihome-skill-sync-merge-design.md) |
| Track model usage | `/usage` incrementally aggregates tokens and costs from supported local sources, including CC Switch, Claude Code, Codex, opencode, and Hermes. Use `/widget` for a compact view or the desktop floating window. [Supported sources](src/lib/usage/sources) |
| Run a task and review its changes | The former FileVision runtime is at `/console`. Browse the file tree, start or stop Claude Code and Codex, inspect logs and diffs, and review run history. The console also supports pipelines, task dispatch, rollback, and Hermes sessions. On first use it can import the legacy database from a sibling `file-visualizer/data.db`. [Task runner](src/lib/fv/agent-runner.ts) · [Migration source](src/lib/fv/paths.ts) |
| Manage providers and keys | The former AI Workbench is at `/workbench`, where you can manage sites and keys and query DeepSeek, OpenAI, or OpenRouter for a balance. Use `/vault` to switch provider configurations for Claude Code, Codex, or opencode, with conflict checks and backups. [Workbench and version history](CHANGELOG.md) · [Vault design](docs/superpowers/specs/2026-08-10-vault-api-manager-design.md) |

<a name="agent--skill-file-format--文件格式"></a>

## Add your own agent definitions

Add a directory in **Settings** and rescan. For an `AGENTS.md` file, the first H1 supplies the agent name and the first paragraph supplies its description. To declare dependencies, list other agents by name under `## Dependencies`. A skill declares its name, description, and `depends-on` entries in the YAML header of `SKILL.md`. The scanner resolves those names and records which definitions refer to each agent. [Agent example](data/sample-agents/commit-helper/AGENTS.md) · [Skill example](data/sample-agents/test-runner/SKILL.md)

<a name="configuration--配置"></a>

## Files, credentials, and external services

- The editor writes directly to Markdown files inside the workspace you selected. In the app’s working directory, `.aihome/config.json` holds scan paths and groups, `layout.json` stores card order, and `relations.json` stores manual graph connections. The file API returns HTTP 403 for paths outside the configured directories. The service can read and write files, and the API has no built-in authentication. Keep it bound to `127.0.0.1` on a trusted machine. [Workspace settings](src/lib/workspace-config.ts) · [Security](SECURITY.md)
- Console run history defaults to `~/.aihome/filevision.db` in your user directory. Starting a task passes its prompt to the selected command-line tool. A cloud-backed tool may send that prompt and any context it reads to its configured provider. Balance queries also send authenticated requests to the selected provider. Browsing the sample requires neither operation. [How Console starts tools](src/lib/fv/agent-runner.ts) · [Workbench implementation](src/lib/workbench)
- Vault encrypts `~/.aihome/vault.enc` with a master password and AES-256-GCM. Losing the master password makes the file unrecoverable. Tool configurations are backed up under `~/.aihome/backups/` before a switch, with the ten most recent backups retained per tool. Workbench manages its keys separately. It uses macOS Keychain by default and requires an explicit encryption key on other systems for key storage. [Vault storage](src/lib/vault/store.ts) · [Tool backups](src/lib/vault/adapters) · [Workbench encryption](src/lib/workbench/crypto.ts)

<a name="desktop-app--桌面版"></a>

## macOS desktop app

The Tauri desktop app runs the web workspace on `127.0.0.1:3010` and adds a tray menu, launch at login, and an always-on-top usage window. On a Mac with the Rust, Tauri, and macOS build tools installed, the script below builds the standalone server, packages a DMG, and checks startup and shutdown.

```sh
bash scripts/smoke-desktop.sh
```

The DMG is written to `src-tauri/target/release/bundle/dmg/`. On Windows, run `npm ci` and `npm run build` once, then double-click [AIHome.cmd](AIHome.cmd). A second launch reuses the current server. Enter `O` to reopen it or `Q` to quit once tasks finish. Choose Codex in Console → Tasks. Analyze the selected workspace in read-only mode or choose Preview changes to review an isolated copy. Check each diff before applying it. Restore a specific version from task history. If the local file has changed, AIHome preserves your edits and reports a conflict. Only UTF-8 additions and modifications can be applied. The Console guide covers Codex, DSH, and WorkBuddy desktop setup and rollback. [Windows Console guide](docs/windows-console.md) · [Desktop build script](scripts/smoke-desktop.sh) · [Platform notes](docs/superpowers/specs/2026-08-10-aihome-desktop-design.md)

<a name="testing--测试"></a>
<a name="verification--验证"></a>
<a name="scripts"></a>

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm run dev -- -p 3011` | Start the local development server |
| `npm run build`, then `npm run start -- -p 3011` | Build and run the production web app |
| `npm run local`, `npm run test:launcher` | Start a loopback-only browser session or verify launch, port fallback, reuse and shutdown after building |
| `npm run build:standalone` | Build the standalone server and copy static assets |
| `npm run lint`, `npx tsc --noEmit`, `npm test` | Run lint, TypeScript checks, and Vitest unit tests |
| `npx playwright install chromium`, then `npm run test:e2e` | Install the test browser and run the end-to-end suite. Use `npm run test:e2e:ui` for interactive runs. |

The onboarding test exercises directory selection, a four-item preview, and saving the workspace. The file API tests check an allowed read and an out-of-bounds request. For Vault tests, point the `AIHOME_VAULT_*` paths for the test vault, tool settings, and backups at temporary directories. CI installs dependencies and runs lint, unit tests, a production build, and Chromium tests on Ubuntu with Node.js 22. [Onboarding tests](e2e/tests/11-onboarding.spec.ts) · [File API tests](e2e/tests/07-api-contract.spec.ts) · [Test configuration](playwright.config.ts) · [CI workflow](.github/workflows/ci.yml)

<a name="tech-stack--技术栈"></a>
<a name="project-structure--项目结构"></a>

### Source map

AIHome uses Next.js 16, React 19, TypeScript, and Tailwind CSS 4. Zustand holds the UI state, dnd-kit handles board interactions, React Flow and dagre draw the graph, and gray-matter reads skill metadata. [Pages and routes](src/app) · [Components](src/components) · [Scanner](src/lib/scanner.ts) · [Path checks](src/lib/path-security.ts) · [State stores](src/stores) · [Dependency versions](package.json)

Framework references include [Next.js](https://nextjs.org/), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), and [Tailwind CSS](https://tailwindcss.com/). For the UI, parser, and tests, see [Zustand](https://github.com/pmndrs/zustand), [React Flow](https://reactflow.dev/), [dagre](https://github.com/dagrejs/dagre), [dnd-kit](https://dndkit.com/), [gray-matter](https://github.com/jonschlinkert/gray-matter), and [Playwright](https://playwright.dev/).

### API

Agent IDs are base64url-encoded file paths. Existing successful response formats are treated as a compatibility contract.

| Route | Methods and purpose |
| --- | --- |
| `/api/agents`, `/api/agents/[id]` | GET the list or POST a new definition. GET, PUT, or DELETE an individual entry. |
| `/api/scan`, `/api/workspace/preview` | POST to rescan or preview paths before saving them |
| `/api/workspace`, `/api/workspace/layout`, `/api/relations` | GET or PUT configuration, board layout, or graph relations |
| `/api/files` | GET or PUT a file inside a configured directory |

<a name="status--roadmap--状态与路线图"></a>
<a name="license"></a>

## Versions and license

The package manifest records version 0.3.0. The changelog separates versioned changes from unreleased work. The roadmaps document earlier plans, with current behavior covered by the source and tests linked above. [Changelog](CHANGELOG.md) · [v0.2 roadmap](docs/v0.2-roadmap.md) · [v0.3 roadmap](docs/v0.3-roadmap.md) · [MIT license](LICENSE)
