// Talking to the clerk stops her where she stands. When the talk ends she has
// to finish the walk it interrupted, not work an imaginary counter mid-aisle.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule } from './scene-modules.ts';

const { StoreClerk } = await loadStoreModule('clerk');
const THREE = await import('three');
after(closeStoreModules);

const register = { x: 0, z: -30, yaw: Math.PI };
function clerk() {
  const hooks = { isAvailable: () => true, getMovies: () => [], onSearch() {} };
  const c = new StoreClerk(null, [], [], hooks, null, { register: { x: 0, z: 0, yaw: Math.PI }, terminals: [] });
  c.registerSpot = register; // a thirty-foot walk from where she stands
  return c;
}
const run = (c: any, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) c.update(1 / 30, new THREE.PerspectiveCamera()); };
const distance = (c: any) => Math.hypot(c.group.position.x - register.x, c.group.position.z - register.z);

test('a chat on the way to the register does not strand her in the aisle', t => {
  const c = clerk();
  t.after(() => c.dispose());
  c.goToRegister();
  run(c, 2);
  const met = distance(c);
  assert.ok(met > 15, 'she is still well short of the register');
  c.talkAtCounter();
  run(c, 3);
  assert.equal(distance(c), met, 'she stands still to talk');
  c.interaction.close();
  run(c, 10);
  assert.ok(distance(c) < .01, `she stopped ${distance(c).toFixed(1)} ft short`);
});

test('a chat where she already stands resumes what she was doing', t => {
  const c = clerk();
  t.after(() => c.dispose());
  c.debugPose(3, 4, 0, 'type');
  run(c, 1);
  c.talkAtCounter();
  run(c, 1);
  c.interaction.close();
  run(c, 1);
  assert.deepEqual([c.group.position.x, c.group.position.z, c.state], [3, 4, 'IDLE']);
});
