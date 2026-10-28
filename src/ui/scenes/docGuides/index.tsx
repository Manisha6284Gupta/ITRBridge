import { copy } from '../../session/copy';
import { guideFor, type DocGuidesProps } from './contract';

/** One pull guide per document, with the way back to the dropzone. */
export function DocGuides({ guide, onBack }: DocGuidesProps) {
  const data = guideFor(guide);

  return (
    <section className="doc-guides" data-guide={data.id}>
      <h2 className="doc-guides__title">{data.title}</h2>
      <p className="doc-guides__intro">{data.intro}</p>

      <ol className="doc-guides__steps">
        {data.steps.map((step) => (
          <li key={step} className="doc-guides__step">
            {step}
          </li>
        ))}
      </ol>

      <button type="button" className="doc-guides__back" onClick={onBack}>
        {copy('action.back')}
      </button>
    </section>
  );
}
