import story from '../../../data/ui/story.en.json';
import type { Story } from './_contract';

export function loadStory(): Story {
  return story as unknown as Story;
}
