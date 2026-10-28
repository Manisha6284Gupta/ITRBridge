import { useState } from 'react';
import { copy } from '../../session/copy';
import type { FilingFile } from '../../session/runFiling';
import { saveSession } from '../../session/store';
import type { DropHeroProps } from './contract';

async function readFiles(files: FileList): Promise<FilingFile[]> {
  return Promise.all(
    Array.from(files).map(async (file) => ({ name: file.name, bytes: await file.arrayBuffer() })),
  );
}

/**
 * The real runner is fetched on first use, not with the page: it carries xlsx and pdf.js, and
 * the first screen needs neither.
 */
async function runOnFirstUse(files: FilingFile[]) {
  const { runFiling } = await import('../../session/runFiling');
  return runFiling(files);
}

/** The first scene: two doors, one dropzone. It never compiles a return from nothing. */
export function DropHero({ onNext, run = runOnFirstUse }: DropHeroProps) {
  const [rows, setRows] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function takeFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;
    setBusy(true);
    setRows([]);
    await saveSession({ door: 'papers' });

    const outcome = await run(await readFiles(files));
    setBusy(false);

    if (outcome.status === 'committed') {
      await saveSession({ result: outcome.result, warnings: outcome.warnings });
      setRows(outcome.warnings);
      onNext();
      return;
    }
    if (outcome.status === 'error') {
      await saveSession({ warnings: outcome.warnings });
      setRows([...outcome.reasons, ...outcome.warnings]);
      return;
    }
    setRows(outcome.warnings);
  }

  return (
    <section className="drop-hero">
      <header className="drop-hero__doors">
        <button
          type="button"
          className="drop-hero__door"
          data-door="papers"
          disabled={busy}
          onClick={() => void saveSession({ door: 'papers' })}
        >
          {copy('door.papers')}
        </button>
        <button
          type="button"
          className="drop-hero__door"
          data-door="empty"
          disabled={busy}
          onClick={() => {
            void saveSession({ door: 'empty' }).then(onNext);
          }}
        >
          {copy('door.empty')}
        </button>
      </header>

      <label className="drop-hero__zone" data-busy={busy ? 'yes' : 'no'}>
        <p className="drop-hero__title">{copy('drop.title')}</p>
        <p className="drop-hero__hint">{copy('drop.hint')}</p>
        <span className="drop-hero__browse">{copy('drop.browse')}</span>
        <input
          type="file"
          multiple
          className="drop-hero__input"
          accept=".pdf,.json,.xls,.xlsx"
          onChange={(event) => void takeFiles(event.target.files)}
        />
      </label>

      {busy && <p className="drop-hero__busy">{copy('state.loading')}</p>}

      <ul className="drop-hero__rows">
        {rows.map((row) => (
          <li key={row} className="drop-hero__row">
            {row}
          </li>
        ))}
      </ul>
    </section>
  );
}
