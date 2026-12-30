# Claude Code Operating Guidelines: Platen Engine

## 1. Project Overview & Architecture

- **Repository**: `@platen/engine` (local folder `paged-engine`, GitHub
  `platenhq/platen-engine`): multi-page pagination for native `contenteditable` editors, with
  page breaks between lines and print output that matches the screen.
- **Host**: Platen, a collaborative document editor in the sibling repo `../docs-editor`
  (Next.js, Lexical, Liveblocks). It installs the engine from npm. Read its `CLAUDE.md` for the
  host side of the contract before changing behaviour the editor relies on.
- **Read first**: `README.md` (API, host contract, printing, limits) and `ARCHITECTURE.md` (the
  float rail, page count, oversized blocks, forced page breaks).
- **How it works**: sheets are painted behind the editor. A zero-height rail of full-width floats
  covers every band between two printable areas, so the browser's own line layout moves each line
  that would land there to the next sheet.
- **Layers**: `src/core/` is pure geometry and style strings; `src/hooks/usePageFlow.ts` observes
  and measures; `src/components/` renders. `src/index.ts` exports the public API.
- **Rules that never bend**:
  - Never write to the editor's DOM: no attributes, inline styles or nodes. Layout is changed only
    through the rail and the engine's own style elements.
  - Never read document text for layout, and never depend on Lexical or any other editor.
  - Keep `src/` browser-safe, with no Node type imports.
  - Never revive the canvas pipeline (`archive/canvas-engine`).
  - Pagination bugs are fixed and released here, never worked around in docs-editor.
- **Layout feedback**: a measurement must not depend on the adjustment made from it, or the layout
  never settles. Prototype new layout behaviour in Chromium under live edits before planning it.

---

## 2. STRICT APPROVAL WORKFLOW (MANDATORY)

### Phase 1: Read-Only Investigation (Default State)

- Every request starts read-only: read files, search, `git status`, `git diff`, `git log`.
- No creating, editing or deleting files, no installs and no modifying commands until approval.

### Phase 2: Proposal

- **Small changes**: an inline proposal listing the files and lines.
- **Medium or large changes**: create or update `implementation_plan.md` in the repo root.

### Phase 3: Halt for Approval

- After presenting the proposal, stop and end the turn. Write nothing until the user says
  "proceed", "approve" or "go ahead". Approval covers that proposal only.
- When the user reports something as done, trust it.

### Planning Files

Local only, listed in `.git/info/exclude` and never committed:

- `implementation_plan.md`: a dated status line; a Done table; a Backlog table (#, item, when,
  waits on); then one numbered section per item with what happens, what was decided, a detailed
  plan, a files table and Verify steps.
- `test_plan.md`: the user's manual checks in docs-editor. "Have ready", "Where to test", lettered
  sections with one `- [ ]` per check saying what to do and what to see, a "Passed (summarised)"
  table and "Still open, carried forward". Tick a box only when the user reports it passes. On a
  failure, leave it unticked and add an indented "Failed <date>: …" note under it.

---

## 3. Environment & Checks

- Windows. Run commands directly (`npm test`, `git status`); no wrapper is needed.
- Line endings are LF in every working copy (`.gitattributes`).
- If every Vitest file fails with "Cannot read properties of undefined (reading 'config')", the
  shell's folder has a lowercase drive letter: change to `C:\...` and run it again.

| Command                  | Purpose                                                            |
| :----------------------- | :----------------------------------------------------------------- |
| `npm run typecheck`      | Types                                                              |
| `npm test`               | Unit tests in Node                                                 |
| `npm run test:browser`   | Layout and real PDF tests (`npx playwright install chromium` once) |
| `npm run format:check`   | Prettier                                                           |
| `npm run build`          | Bundles and declarations                                           |
| `npm run check:exports`  | Package exports and types                                          |
| `npm run security:check` | Dependency audit                                                   |

- **Testing a local build in docs-editor**: `npm run build`, `npm pack`, then install the `.tgz`
  there. Never use `npm link` or a `file:` dependency: two copies of React break hooks. Restore the
  npm version range before anything is committed there.

---

## 4. Git & Version Control Rules

### 4.1 Branches

- Branch from `dev`; open PRs into `dev`. `dev` then goes into `main`.
- Release Please owns `main`, `CHANGELOG.md` and the version; never edit them by hand.
- Never skip hooks with `--no-verify`.

### 4.2 Git Commits

- **Only when asked**: do not commit, push, or generate commit messages or git commands otherwise.
- **Format**: Conventional Commits (`feat(scope):`, `fix(scope):`, `docs(scope):`, ...).
- **Strict line limit**: every line (title, body, bullets) under 100 characters.
- **No implementation details**: say what changed for users or the system, not how. No JSX or HTML
  tags, CSS classes or code identifiers.
- **From the real diff**: run `git status` and `git diff` first. For moved files, list every
  functional change made in the move.
- **Granular flat bullets**: one per behavioural change, split into logical batches.
- **No AI attribution**: never add `Co-Authored-By` trailers, "Generated with" lines or similar to
  commits or pull requests.
- **Shell-safe output**: quoted for copy-pasting in Bash and Windows terminals.

### 4.3 Pull Requests

- **Tone:** formal, as in a release note. No casual phrasing, first person or marketing language.
- **Title:** a conventional commit header, lowercase after the scope, that starts with a verb and
  names the main capability: `feat(flow): start a new page after a forced page break`. Never name
  roadmap items or phases.
- **Template:** these sections, in this order. Breaking Changes appears only when something existing
  stops working or must be migrated.

  ```markdown
  ## Breaking Changes

  - One bullet per change that existing hosts must account for.

  ## Summary

  Introduces print output that matches the screen, so each sheet becomes one printed page. This
  ensures the same line breaks, margins, headers and footers on paper.

  ## Key Changes

  - Print each sheet as one page at the document's paper size.
  - Hide the rest of the host page while printing.
  ```

- **Summary:** one short paragraph that opens with a present-tense verb (Introduces, Adds, Fixes),
  then a sentence starting "This includes…" or "This ensures…".
- **Key Changes:** flat bullets, one behaviour each, never file names. Each starts with an
  imperative verb and ends with a full stop.
- No Test plan, Testing or follow-up sections; mention those in chat.
- Generate from the real commits (`git log` against the base branch), never from memory.
- `gh` is not installed: push the branch and hand over the title and body; the user opens the PR.

---

## 5. Code Practices & Standards

- Put arithmetic in pure functions in `src/core/`; keep measuring in the hook and rendering in
  components.
- Components accept fresh option objects on every render: depend on primitive values, and change
  state only when the result differs.
- No new runtime dependencies. React and React DOM 18 and 19 are peer dependencies.
- Everything exported from `src/index.ts` is public API. Removing or changing it is breaking.
- Development warnings start with `[@platen/engine]`, name the element and fire once per element.
- Every change gets unit tests, Chromium layout tests and print tests, and print must match the
  screen page for page. Layout tests edit the DOM directly, as an editor does, and check that the
  layout settles.
