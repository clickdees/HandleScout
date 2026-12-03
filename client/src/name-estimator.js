import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as zxcvbnCommonPackage from '@zxcvbn-ts/language-common';

const zxcvbn = new ZxcvbnFactory({
  dictionary: { ...zxcvbnCommonPackage.dictionary },
  graphs: zxcvbnCommonPackage.adjacencyGraphs
});

const COMMON_HANDLE_TOKENS = new Set([
  'pro', 'zone', 'world', 'buzz', 'hub', 'official', 'real', 'the',
  'hq', 'tv', 'live', 'daily', 'club', 'labs', 'studio', 'media', 'app'
]);

export function estimateTakenProbability(handle, tokens = [], platformUsers = 1_000_000_000) {
  const normalized = handle.toLowerCase();
  const result = zxcvbn.check(normalized);
  let effectiveGuesses = result.guesses;

  const parts = tokens.length ? tokens.map((token) => token.toLowerCase()) : [normalized];
  for (const part of parts) {
    if (COMMON_HANDLE_TOKENS.has(part)) effectiveGuesses *= 0.15;
  }

  if (normalized.length <= 8) effectiveGuesses *= 0.1;
  else if (normalized.length >= 13) effectiveGuesses *= 2.5;

  const calibrationFactor = 500;
  const singleUserProbability = 1 / Math.max(1, effectiveGuesses * calibrationFactor);
  const probabilityTaken = 1 - Math.exp(-platformUsers * singleUserProbability);
  return Math.min(99.9, Math.max(0.1, +(probabilityTaken * 100).toFixed(1)));
}
