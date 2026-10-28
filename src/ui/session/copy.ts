import copyTable from '../../../data/ui/copy.en.json';
import type { CopyKey } from './copy.types';

export type CopyParams = Record<string, string | number>;

type CopyTable = Record<string, string>;

export function resolveCopy(table: CopyTable, key: string, params: CopyParams = {}): string {
  const template = table[key];
  if (typeof template !== 'string') throw new Error(`unknown copy key: ${key}`);
  return template.replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
    if (!Object.hasOwn(params, name)) {
      throw new Error(`copy key ${key} needs ${placeholder}`);
    }
    return String(params[name]);
  });
}

export function copy(key: CopyKey, params?: CopyParams): string {
  return resolveCopy(copyTable as CopyTable, key, params);
}

export function useCopy(key: CopyKey, params?: CopyParams): string {
  return copy(key, params);
}
