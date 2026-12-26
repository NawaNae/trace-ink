import * as OpenCC from 'opencc-js';
import type { ScriptConversion } from '../types';

let toTwConverter: ((text: string) => string) | null = null;
let toCnConverter: ((text: string) => string) | null = null;

export function convertScript(text: string, mode: ScriptConversion): string {
  if (!text || mode === 'original') return text;
  try {
    if (mode === 'tw') {
      if (!toTwConverter) {
        toTwConverter = OpenCC.Converter({ from: 'cn', to: 'tw' });
      }
      return toTwConverter(text);
    }
    if (mode === 'cn') {
      if (!toCnConverter) {
        toCnConverter = OpenCC.Converter({ from: 'tw', to: 'cn' });
      }
      return toCnConverter(text);
    }
  } catch {
    return text;
  }
  return text;
}
