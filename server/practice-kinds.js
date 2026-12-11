const aliases = {
  chat: 'conversation', speaking: 'conversation', listen: 'listening', read: 'reading',
  write: 'writing', sentence: 'puzzle', order: 'puzzle', builder: 'puzzle', constructor: 'puzzle',
  vocabulary: 'vocab', word: 'vocab', words: 'vocab', dictionary: 'vocab', flashcards: 'vocab',
  repetition: 'review', lesson: 'daily', mixed: 'daily',
};
export const exerciseKinds=new Set(['daily','mix','listening','reading','writing','grammar','puzzle','vocab','review','conversation','assignment','pronunciation','translation','handbook','recommended','level-test']);
export function canonicalKind(kind) { return Object.hasOwn(aliases,kind) ? aliases[kind] : kind; }
