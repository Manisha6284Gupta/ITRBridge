import { compileFiling } from './compile';
import type { FilingReply, FilingRequest } from './runFiling';

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<FilingRequest>) => void) | null;
  postMessage(message: FilingReply): void;
};

scope.onmessage = (event: MessageEvent<FilingRequest>) => {
  void compileFiling(event.data).then((reply) => scope.postMessage(reply));
};

export {};
