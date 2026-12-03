# ITRBridge — rules for every agent session

Read this first. These rules stay in force until the founder changes them here.
If another document disagrees with a rule below, the rule below wins and the
other document is fixed.

## Which document wins

1. `docs/ITRBridge-master-blueprint-v2.md` — the product spec and locked decisions
2. `docs/ITRBridge-architecture.md` — folders, plugin contract, form schema matrix
3. `docs/ITRBridge-wedge-and-pricing.md` — product and price decisions
4. The active plan in `docs/superpowers/plans/` — the order of work and its steps
5. `Research/*` — evidence only, never a rule

Change a plan or a document only after a reviewer has read it and the claims were
checked against the real sources. Asking a reviewer, or any other agent, to help
needs the founder's permission in that chat, every time.

## Talk to the founder in plain English

Write so a non-native reader understands on the first read. No agent or
engineering slang: say "important" not "load-bearing", "show" not "surface",
"merge" not "land", "check" not "gate", "connect" not "wire up". If a technical
word is needed, explain it the first time. Read your reply again before sending it.

## Response style

- Explain concepts in plain, simple language before showing code.
- Break answers into short bullet points or numbered steps.
- Avoid heavy jargon; if you use a technical term, explain it in one short sentence.
- Walk through changes step by step so the founder can follow how it works.

## Red-lines — never broken

- The app reads papers and answers locally. No portal credentials, no submitting,
  no scraping, and no compiled JSON on a server. The browser (IndexedDB) is the
  only store.
- The product promise is that the person types as little as possible. Every paper
  must be read from the file the person already has — PDF, image, spreadsheet,
  text or JSON — and the reading must fill the return. Typing is the fallback for
  the few cases a reader cannot cover, never the main path.
  - A paper that can only be typed in is a missing reader. Treat it as a bug to
    fix, not a design to ship, and do not present it as a normal choice.
  - Only offer typing where no reader exists yet, say plainly that it is a
    fallback, and write down the missing reader as an open item.
  - Never build a screen, a table or a plan that puts typing and reading side by
    side as equal ways to enter the same numbers.
- Money is whole paise; rates are whole basis points. No decimal money in `src/`.
- The oracle sets the expected values: `compute(inp, today)` through the dev
  wrapper, with pinned dates. A hand-calculated value never beats a golden value.
- `data/cbdt/` schemas are the truth (hashes in `data/cbdt/MANIFEST`). Check a
  field name with a node command against those files, never from memory.
- Files go in `src/{modules,sections,forms,core}`, with matching `test/`, `data/`
  and `scripts/` folders. Manifests hold data only. A plugin writes only inside
  its own form's `schemaRef` paths. Checks across forms live in core.
- Nothing is silent. An unmapped or unfillable value becomes a loud leftover,
  warning or `manual_review_needed`. A value that cannot be read throws a typed error.
- Tests mirror `src` one to one (`test/<area>/<name>.test.ts`). Every commit is
  green: `npx vitest run`.
- Never run a destructive command. That means all git commands that delete work
  or rewrite history (`reset --hard`, `checkout -- .`, `restore`, `clean -fd`,
  `branch -D`, `push --force`, `rebase`, `stash drop`, `filter-branch`,
  `update-ref -d`, amending a commit), no `rm`/`del`/`rmdir` outside scratch files
  this session made, no `git rm`, and no overwriting a file you have not read.
  If a fix seems to need one, stop, name the exact command and wait for a yes.
  Reading commands (`git status`, `git log`, `git diff`) are fine.

## How work happens

- No work without permission, every time. Editing, building, changing a test,
  deleting, reverting and config changes all count. Permission covers only the
  item named in the founder's last message. Stop and ask when unsure.
- One item, one permission. Finish it, report, then wait. Do not start the next
  item just because it is written down.
- A question is not a task. Answer it; do not start fixing.
- Follow the plan's task order. For each task: failing test first, then the code,
  then green, then one single-purpose commit, then the full suite.
- Before changing shared code, find every caller. Fix the cause, not the symptom.
- New behaviour ships with its test. Trivial changes need none.
- Look before you create; reuse the helpers already there. No new dependency
  unless the plan names it (allowed today: ajv@6, pdfjs-dist, xlsx, js-yaml,
  tesseract.js).
- Check a fact against the real source before putting it in a plan or document.
- No reviewer or other agent without the founder's permission in that chat.
  Keep the plain-English rule above in every reply.

### PM role

- The orchestrator is the team lead. The PM sends the founder's approved
  request to the team lead and gets status from the team lead. The PM does not
  watch the orchestrator or workers, read their screens, poll their sessions,
  or do their checks. The PM waits for the team lead's report and passes it to
  the founder.
- The PM does not take on extra duties. No unrequested checks, fixes,
  research, or follow-up work. If a decision is needed, ask the founder;
  otherwise wait.

### Worker lifecycle

One worker session = one task. When the orchestrator's review of a task passes,
the orchestrator closes that worker's Herdr pane and session. Never reuse a
worker for an unrelated task, because the old context wastes tokens and leaks
wrong assumptions into the new task. The worker gets one follow-up only to fix
defects in its own task. The next task gets a fresh worker that reads AGENTS.md
plus its task brief.

The orchestrator delegates the whole task and waits for the worker's report. It
does not watch the worker's screen, poll its session, or repeat progress checks
while the worker is running. It reviews the report, diff and checks once after
the worker finishes. It steps in earlier only when the worker reports a blocker
or the founder asks.

Every new implementation worker must have an exhaustive review of its own diff
by a delegated read-only subagent before it reports. The worker gives the
subagent the task brief and the diff, fixes every finding, and records the
subagent session id and the findings in its status file. The orchestrator
checks that the pass happened before it accepts the task.

Each worker gets one reviewer round, not a loop. The reviewer checks the task
brief and the worker's diff for defects; it does not propose new features. The
worker fixes those findings and reports. A finding outside the task goes in the
status file as a follow-up for the founder, never into the diff.

The task brief says what is out of scope as well as what is in. If a worker adds
work the brief did not name, the orchestrator stops it, keeps only the named
work, and does not review the extra code again. A task whose diff grows past
the files and behaviour the brief names is stopped and trimmed before any
commit.

Launch a worker that can be steered and stopped. Never use a one-shot
`opencode run` for multi-step implementation or review work.

When a model keeps answering "overloaded" or a task stops moving, stop waiting:
take over the remaining work or start one fresh, narrow task. Do not keep
retrying or restart the same loop.

Killing a worker's terminal does not stop its server session. Interrupt the
session too, and check that no process still writes files before trimming or
committing.

Set the worker's model when launching it. Never send a TUI slash command such as
`/model` through `hc send`; that creates a chat message, not a model change.
Every worker uses only `deploy/glm-5.3-flash`. Never switch to another model
yourself. If that model gives an error or is unavailable, do not start the
worker. Tell the founder the exact error and wait.

## Keep it small

Write only what the current task needs: no "for later" code, options, wrappers
or extra exports. The shortest working change wins. Deleting beats adding. Keep
the shape the code already has; simple and steady beats clever.

## Where things are

- Schemas: `data/cbdt/` · Golden values: `test/golden/cases.json` · Utility notes:
  `Research/cbdt-utility/` (local only, git-ignored) · Competition notes:
  `Research/competition-2026-10.md` · Plans and specs: `docs/superpowers/`
- Real Form 16 samples and golden reviews come from the founder. Never replace
  them with made-up ones.

## Where the project stands (informational, not a rule)

The full item list and its true status live in `docs/ITRBridge-deferred.md`. If
this section disagrees with that list or with the code/tests, they win and this
section is fixed.

- The core pipeline, the landing page (`/`) and the app (`/app`) are built. The
  current work is the manual-return and interview update:
  `docs/superpowers/plans/2026-11-22-itrbridge-manual-return.md` (22 tasks), with
  its design in `docs/superpowers/specs/2026-11-22-itrbridge-manual-return-design.md`.
- Still open: D1 needs a reviewer to read its source; D7 needs a non-zero golden;
  D8 needs a real PDF checked in a browser; D26 needs real masked samples; D29
  needs a run through the 2026 filing utility; D55 needs the founder to look at
  the new screens and refresh three pictures. D4 and D5 wait for a second year;
  D17 keeps its refusal for actual business profit.
- A tax rule needs an official government source before an item is marked DONE;
  an unchecked reading stays PARTIAL.
- There is no page weight limit. The founder withdrew the 400 KB landing budget
  on 2026-10-30.
