import { copy } from '../../session/copy';
import type { SaveStatus } from '../../session/store';
import { Icon } from '../Icon';
import { ThemeToggle } from '../ThemeToggle';

export interface AppHeaderProps {
  saveState: SaveStatus;
  /** The open point, or null before one is chosen; decides whether the breadcrumb shows at all. */
  currentPoint: string | null;
  pointLabel: string | null;
  chapterLabel: string | null;
  /** The open section, shown as the last crumb only on a section screen. */
  sectionLabel: string | null;
}

/**
 * The one agreed top bar, and nothing else: the wordmark hard left, the You / Start pill, the save
 * state, and the theme switch far right. A papers button, form badge or step pills were left out on
 * purpose until the founder approves them.
 *
 * The save state shows an icon but keeps its words in the markup, so a screen reader hears the
 * outcome rather than being told there is an icon.
 */
export function AppHeader({
  saveState,
  currentPoint,
  pointLabel,
  chapterLabel,
  sectionLabel,
}: AppHeaderProps) {
  return (
    <header className="app-header">
      <a className="app-header__brand" href="/app">
        {copy('app.name')}
      </a>

      {currentPoint === null ? (
        <span className="app-header__pill">{copy('shell.youStart')}</span>
      ) : (
        <nav className="app-header__crumbs" aria-label={copy('shell.breadcrumb')}>
          {chapterLabel === null ? null : (
            <>
              <span className="app-header__crumb">{chapterLabel}</span>
              <span className="app-header__crumb-sep" aria-hidden="true">
                /
              </span>
            </>
          )}
          <span
            className="app-header__crumb"
            aria-current={sectionLabel === null ? 'page' : undefined}
          >
            {pointLabel}
          </span>
          {sectionLabel === null ? null : (
            <>
              <span className="app-header__crumb-sep" aria-hidden="true">
                /
              </span>
              <span className="app-header__crumb" aria-current="page">
                {sectionLabel}
              </span>
            </>
          )}
        </nav>
      )}

      <div className="app-header__tools">
        <span className="app-header__save" data-save={saveState} role="status">
          <Icon name="save" />
          <span className="app-header__save-text">{saveLabel(saveState)}</span>
        </span>
        <ThemeToggle />
      </div>
    </header>
  );
}

/** The words a screen reader hears; the visible mark is the icon beside them. */
function saveLabel(state: SaveStatus): string {
  if (state === 'saving') return copy('shell.save.saving');
  if (state === 'memory') return copy('shell.save.memory');
  if (state === 'stored') return copy('shell.save.stored');
  return copy('shell.save.saved');
}
