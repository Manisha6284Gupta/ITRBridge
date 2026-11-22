export type Door = 'papers' | 'empty';

export type FormKey = 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4';

export type SceneId =
  | 'start'
  | 'resume'
  | 'facts'
  | 'dropHero'
  | 'documents'
  | 'docGuides'
  | 'extraction'
  | 'review'
  | 'questions'
  | 'regimeCompare'
  | 'fixThese'
  | 'downloadGuide'
  | 'manualReview'
  | 'section';

export interface StoryScene {
  id: SceneId;
  doors: Door[];
  forms: FormKey[];
}

export interface Story {
  scenes: StoryScene[];
  pending: SceneId[];
}

export interface SceneProps<VM> {
  vm: VM;
  onNext: () => void;
  onBack: () => void;
}
