import test from 'node:test'; import assert from 'node:assert/strict'; import { compare, splitLines } from '../src/facts.js';
const s = (a, b) => compare(a, b).status;
test('same facts in other words pass', () => {
  assert.equal(s('The meeting starts at 3 PM.', 'The meeting starts at 3:00 p.m.'), 'match');
  assert.equal(s('Children under 5 are free.', 'Children under five are free.'), 'match');
  assert.equal(s('Do not use the north stairs.', "Don't use the north stairs."), 'match');
  assert.equal(s('Apply before May 30.', 'Apply before May 30th.'), 'match');
});
test('changed facts are held', () => {
  assert.equal(s('Tickets cost $12.', 'Tickets cost $22.'), 'changed');
  assert.equal(s('Rent is due on February 1.', 'The rent is due on February 26.'), 'changed');
  assert.equal(s('Please go to Room 214.', 'Please go to room 241.'), 'changed');
  assert.equal(s('The bus leaves at 7:30 AM.', 'The bus leaves at 6:30.'), 'changed');
});
test('a lost or added "not" is held', () => {
  assert.equal(s('Do not drink the tap water.', 'Drink tap water.'), 'changed');
  assert.equal(s('Bring your ticket.', "Don't bring your ticket."), 'changed');
});
test('a lost key word is held', () => assert.equal(s('School is closed on Thursday.', 'The school is open on Thursday.'), 'unclear'));
test('an empty readback never passes', () => assert.notEqual(s('The gym is closed.', ''), 'match'));
test('p.m. does not split a sentence', () => assert.deepEqual(splitLines('Open at 3 p.m. Monday. Bring food.'), ['Open at 3 pm Monday.', 'Bring food.']));
// Holes found in review after the benchmark run. Each of these used to pass.
test('opposite meanings are held', () => {
  for (const [a, b] of [
    ['The elevator is broken.', 'The elevator is working.'],
    ['Parking is free on Sunday.', 'Parking costs on Sunday.'],
    ['Do not enter the north door.', 'Do not exit the north door.'],
    ['The gym is closed today.', 'The gym is closed tomorrow.'],
    ['Return the form before January 20.', 'Return the form after January 20.'],
    ['The west door is locked after 6 PM.', 'The west door is locked before 6 PM.'],
    ['Bring one photo.', 'Bring photos.'],
    ['The meeting is at 3 PM.', 'The meeting is at 3 AM.'],
  ]) assert.notEqual(s(a, b), 'match', `${a} => ${b}`);
  assert.equal(s('Bring 1 photo.', 'Bring one photo.'), 'match');
});
