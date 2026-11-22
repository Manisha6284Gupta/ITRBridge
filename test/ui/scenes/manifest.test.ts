import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FormKey as CoreFormKey } from '../../../src/sections/_contract';
import type { SceneId } from '../../../src/ui/scenes/_contract';
import { loadStory } from '../../../src/ui/scenes/_manifest';

const ROOT = process.cwd();
const SCENES_DIR = join(ROOT, 'src/ui/scenes');
const story = loadStory();

const CORE_FORMS = ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'] satisfies CoreFormKey[];
const DOORS = ['papers', 'empty'];

const EXPECTED: SceneId[] = [
  'documents',
  'section',
  'review',
  'regimeCompare',
  'fixThese',
  'downloadGuide',
  // The error branch: a refused or unreadable filing lands here, never on a blank screen.
  'manualReview',
];

function sceneFolders(): string[] {
  return readdirSync(SCENES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();
}

/**
 * Screens the runner can render but never shows as a stop: before a door, or the legacy screens
 * kept for records written before the two flows were connected. The list names only folders that
 * exist — the equality below compares it to the folders on disk.
 * `questions` is the old one-page form. The sections replaced it in the journey; the runner maps a
 * record saved on it to the sections, so the folder stays until those records are long gone.
 */
const NOT_A_STOP: SceneId[] = [
  'start',
  'resume',
  'facts',
  'dropHero',
  'docGuides',
  'extraction',
  'questions',
];

function builtScenes(): string[] {
  return story.scenes
    .map((scene) => scene.id)
    .filter((id) => existsSync(join(SCENES_DIR, id, 'index.tsx')))
    .concat(NOT_A_STOP)
    .sort();
}

describe('story spine', () => {
  it('orders the scenes as the spec does', () => {
    expect(story.scenes.map((scene) => scene.id)).toEqual(EXPECTED);
  });

  it('never repeats a scene id', () => {
    const ids = story.scenes.map((scene) => scene.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only uses manifest doors', () => {
    for (const scene of story.scenes) {
      expect(scene.doors.length, scene.id).toBeGreaterThan(0);
      for (const door of scene.doors) expect(DOORS, scene.id).toContain(door);
    }
  });

  it('only uses the four core forms', () => {
    for (const scene of story.scenes) {
      expect(scene.forms.length, scene.id).toBeGreaterThan(0);
      for (const form of scene.forms) expect(CORE_FORMS, scene.id).toContain(form);
    }
  });
});

describe('manifest ↔ folders', () => {
  it('has an island or a pending line for every scene', () => {
    for (const scene of story.scenes) {
      const built = existsSync(join(SCENES_DIR, scene.id, 'index.tsx'));
      expect(built || story.pending.includes(scene.id), scene.id).toBe(true);
    }
  });

  it('keeps the pending list honest', () => {
    for (const id of story.pending) {
      expect(EXPECTED, id).toContain(id);
      expect(existsSync(join(SCENES_DIR, id, 'index.tsx')), `${id} is built but still pending`).toBe(
        false,
      );
    }
  });

  it('accounts for every scene folder and every built scene', () => {
    expect(sceneFolders()).toEqual(builtScenes());
  });
});
