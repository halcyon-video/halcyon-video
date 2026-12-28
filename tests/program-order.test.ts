// The order a headset's things are drawn in: a program's together, and nothing
// moved that has a place of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgramOrder } from '../src/program-order.ts';

const programs = new Map<object, { currentProgram?: { id: number } }>();
let made = 0;
const material = (program?: number) => { const m = { id: made++ }; programs.set(m, program === undefined ? {} : { currentProgram: { id: program } }); return m; };
const thing = (name: string, m: object, more = {}) => ({ name, id: made++, material: m, object: {}, groupOrder: 0, renderOrder: 0, z: 0, ...more });
const drawn = (order: ProgramOrder, list: any[]) => { order.begin(); return [...list].sort(order.compare).map(item => item.name).join(' '); };
const order = () => new ProgramOrder({ properties: { get: (m: object) => programs.get(m) } } as any);

test('the things of one program come one after another', () => {
  const list = [7, 3, 7, 3, 7].map((program, i) => thing(`${program}${'abcde'[i]}`, material(program)));
  assert.equal(drawn(order(), list), '3b 3d 7a 7c 7e');
});

test('a place of its own in the order comes first', () => {
  const list = [thing('late', material(1), { renderOrder: 5 }), thing('usual', material(9)), thing('early', material(9), { groupOrder: -1 })];
  assert.equal(drawn(order(), list), 'early usual late');
});

test('one material drawn both ways changes program once, not at every turn', () => {
  const shared = material(4);
  const list = ['a', 'b', 'c', 'd'].map((name, i) => thing(name, shared, { object: { isInstancedMesh: i % 2 === 0 } }));
  assert.equal(drawn(order(), list), 'b d a c');
});

test('near things of one material are drawn first, and hide what is behind them', () => {
  const m = material(2);
  assert.equal(drawn(order(), [thing('far', m, { z: 9 }), thing('near', m, { z: 1 })]), 'near far');
});

test('a material that has no program yet is no obstacle, and gets its place later', () => {
  const fresh = material(), list = [thing('old', material(5)), thing('new', fresh), thing('other', material(8))], sorted = order();
  assert.equal(drawn(sorted, list), 'new old other');
  programs.set(fresh, { currentProgram: { id: 6 } });
  for (let i = 0; i < 64; i++) sorted.begin();
  assert.equal(drawn(sorted, list), 'old new other');
});
