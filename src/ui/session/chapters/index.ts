// The seven chapters, in the form's own order: salary, house, other income, shares, savings,
// tax already paid, tax this year. Each reader owns the form paths for its head.
import type { Chapter } from './context';
import { house } from './house';
import { other } from './other';
import { paid } from './paid';
import { salary } from './salary';
import { savings } from './savings';
import { shares } from './shares';
import { tax } from './tax';

export const CHAPTERS: Chapter[] = [salary, house, other, shares, savings, paid, tax];
export type { Chapter, ChapterContext } from './context';
