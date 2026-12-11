import assert from 'node:assert/strict';
import test from 'node:test';
import { pronunciationCoach } from '../server/pronunciation-coach.js';
import { words } from '../server/curriculum-words.js';
import { speakingPhrases } from '../server/phrase-bank.js';

test('all built-in cue words have an attested, inflected glossary entry', () => {
  const examples = [...words,...speakingPhrases, {term:'possess',example:'They possess a large house in the countryside.',level:'B1'}];
  for (const word of examples) {
    const coach = pronunciationCoach({reference:word.example, transcript:word.example, level:word.level, focusWord:word.term});
    const card = coach.glossary[0];
    assert.ok(card.word.startsWith(word.term.slice(0,4)), word.term);
    assert.match(card.ipa, /^\/[^/]+\/$/);
    assert.ok(card.syllables >= 1);
    assert.ok(card.stressSyllable === null || (card.stressSyllable >= 1 && card.stressSyllable <= card.syllables));
    assert.ok(coach.tip.length > 10 && typeof card.tip === 'string');
    assert.equal('score' in coach, false);
  }
  const possess = pronunciationCoach({reference:examples.at(-1).example}).glossary[0];
  assert.deepEqual([possess.word, possess.ipa, possess.stressSyllable], ['possess','/pəˈzɛs/',2]);
});

test('uses reference words for suggestions and accepts spelling or written-out contractions when aligning', () => {
  for (const [reference,transcript] of [
    ['My neighbour chose the colour of the table.','My neighbor chose the color of the table.'],
    ['I cannot change the arrangement.','I can’t change the arrangement.'],
    ['I am waiting here for their reply.','I’m waiting hear for there reply.'],
  ]) {
    const baseline = pronunciationCoach({reference, transcript:reference, level:'B2'});
    assert.deepEqual(pronunciationCoach({reference,transcript,level:'B2'}), baseline);
  }
  const coach = pronunciationCoach({reference:'The library sent the receipt today.',transcript:'The library sent the recipe today.'});
  assert.equal(coach.glossary[0].word, 'receipt');
  assert.equal(coach.glossary[0].stressSyllable, 2);
  assert.equal(pronunciationCoach({reference:'The library sent the receipt today.',focusWords:['library']}).glossary[0].word, 'library');
});

test('context disambiguates homographs and unknown words receive no invented IPA', () => {
  const card = (reference, word) => pronunciationCoach({reference,focusWords:[word],level:'C2'}).glossary.find(x=>x.word===word);
  assert.equal(card('We estimate the cost.','estimate').ipa,'/ˈɛstəˌmeɪt/');
  assert.equal(card('Our original estimate was low.','estimate').ipa,'/ˈɛstəmət/');
  assert.equal(card('I have read the story.','read').ipa,'/ɹɛd/');
  assert.equal(card('We can read tomorrow.','read').ipa,'/ɹid/');
  assert.equal(card('Read.','read'), undefined);
  assert.equal(card('Flargloph.','flargloph'), undefined);
  assert.equal(pronunciationCoach({reference:'constructor',transcript:'builder'}).glossary[0].word,'constructor');
  assert.deepEqual(pronunciationCoach({reference:42}).glossary,[]);
  const args = {reference:'Please return the keys tomorrow.'};
  assert.equal(pronunciationCoach({...args,level:'A1'}).glossary.length,1);
  assert.ok(pronunciationCoach({...args,level:'C2'}).glossary.length>1);
  assert.notEqual(pronunciationCoach({...args,level:'B1'}).tip,pronunciationCoach({...args,level:'C2'}).tip);
});

test('withholds acoustic feedback on unrelated words, an empty transcript or an unrelated long continuation', () => {
  const reference = 'Can you carry the bags outside?';
  const matches = transcript => pronunciationCoach({reference,transcript}).referenceMatched;
  assert.equal(matches('Can you carry the bags outside?'),true);
  assert.equal(matches('Can you bring the bags outside?'),true);
  assert.equal(matches('Can you do the work inside?'),false);
  assert.equal(matches('Can you carry the bags outside and later look for a book on a different street?'),false);
  assert.equal(matches(''),false);
  assert.equal(pronunciationCoach({reference:"I cannot go",transcript:"I can't go"}).referenceMatched,true);
});
