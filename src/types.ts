export interface Paragraph {
  id: string;
  source: string;
  target: string;
  status: 'untranslated' | 'translating' | 'translated' | 'queued';
  error?: string;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  paragraphs: Paragraph[];
  progress: number; // Percentage of translated paragraphs
}

export interface GlossaryItem {
  id: string;
  source: string;
  target: string;
  description?: string;
}

export type TranslationStyle = 'literary' | 'literal' | 'simplified' | 'academic' | 'poetic';
