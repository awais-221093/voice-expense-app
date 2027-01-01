import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createHolder, spaceLevel } from '@/features/storage/holder';

const MB = 1024 * 1024;

function setup() {
  const phone = { full: false };
  const written: string[] = [];
  const holder = createHolder<string>(
    () => phone.full,
    (item) => written.push(item),
  );
  return { phone, written, holder };
}

test('levels', () => {
  assert.equal(spaceLevel(0), 'full');
  assert.equal(spaceLevel(19 * MB), 'full');
  assert.equal(spaceLevel(20 * MB), 'low');
  assert.equal(spaceLevel(199 * MB), 'low');
  assert.equal(spaceLevel(200 * MB), 'ok');
});

test('with space, a write happens at once', () => {
  const { written, holder } = setup();
  assert.equal(holder.save('a'), true);
  assert.deepEqual(written, ['a']);
});

test('on a full phone nothing is written, and it is all written once, in order, when there is space', () => {
  const { phone, written, holder } = setup();
  phone.full = true;
  assert.equal(holder.save('note'), false);
  assert.equal(holder.save('edit'), false);
  assert.equal(holder.flush(), 0);
  assert.deepEqual([written, holder.held()], [[], ['note', 'edit']]);

  phone.full = false;
  assert.equal(holder.flush(), 2);
  assert.equal(holder.flush(), 0);
  assert.deepEqual([written, holder.held()], [['note', 'edit'], []]);
});

test('a new write never overtakes the waiting ones', () => {
  const { phone, written, holder } = setup();
  phone.full = true;
  holder.save('create');
  phone.full = false;
  holder.save('change');
  assert.deepEqual(written, ['create', 'change']);
});

test('if the phone fills up again while saving, nothing is lost', () => {
  const written: string[] = [];
  let full = true;
  const holder = createHolder<string>(
    () => full,
    (item) => {
      written.push(item);
      full = true;
    },
  );
  holder.save('a');
  full = false;
  assert.equal(holder.save('b'), false);
  assert.deepEqual([written, holder.held()], [['a'], ['b']]);
});

test('signing out forgets what was waiting', () => {
  const { phone, written, holder } = setup();
  phone.full = true;
  holder.save('a');
  holder.drop();
  phone.full = false;
  assert.equal(holder.flush(), 0);
  assert.deepEqual(written, []);
});
