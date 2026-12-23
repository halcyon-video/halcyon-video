// A suspended computer wakes with its timers still counting from where they
// stopped, while the wall clock has moved on. The rental lockout ends at a
// wall-clock instant, so the door must not wait out the hours spent asleep.
import { after, mock, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { closeStoreModules, loadStoreModule, page } from './scene-modules.ts';

const rental = await loadStoreModule('store-rental');
after(closeStoreModules);

function lockedOut(t: TestContext, until: Date) {
  const scene: any = { opened: 0, rentalUnlocked: false, rentalUnlockTimer: null, rentalWakeHooked: false,
    rentalRecord: { items: ['film'], checkoutAt: new Date().toISOString(), unlockAt: until.toISOString() },
    onConsoleLog() {}, requestRender() {} };
  scene.backRoom = { setDoorUnlocked: () => scene.opened++ };
  scene.onRentalWake = scene.checkRentalClock = () => rental.checkRentalClock(scene);
  scene.scheduleRentalUnlock = () => rental.scheduleRentalUnlock(scene);
  scene.clearRentalUnlockSchedule = (unhook = true) => rental.clearRentalUnlockSchedule(scene, unhook);
  rental.scheduleRentalUnlock(scene);
  t.after(() => rental.clearRentalUnlockSchedule(scene));
  return scene;
}
const wakeListeners = () => page.window.listenerCount('focus') + page.document.listenerCount('visibilitychange');
const ownedByOthers = wakeListeners(); // store-foreground.ts listens for the life of the page

test('the door unlocks on time after the computer slept through the lockout', t => {
  mock.timers.enable({ apis: ['setTimeout'] }); // the timer clock: stands still while suspended
  const RealDate = globalThis.Date;
  let wall = new RealDate(2026, 11, 22, 22, 0).getTime();
  globalThis.Date = class extends RealDate {
    constructor(...a: any[]) { if (a.length) super(...a as [any]); else super(wall); }
    static now() { return wall; }
  } as DateConstructor;
  try {
    const scene = lockedOut(t, new RealDate(2026, 11, 23, 12, 0));
    wall = new RealDate(2026, 11, 23, 13, 0).getTime(); // slept 15 hours; no focus event on waking
    for (let minute = 0; minute < 5; minute++) { wall += 60_000; mock.timers.tick(60_000); }
    assert.equal(scene.opened, 1, 'an hour past noon the door is open');
    assert.equal(scene.rentalUnlockTimer, null, 'and nothing keeps polling');
    assert.equal(wakeListeners(), ownedByOthers);
  } finally { globalThis.Date = RealDate; mock.timers.reset(); }
});

test('an ordinary evening stays locked until the hour, then opens once', t => {
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 11, 23, 11, 0) });
  try {
    const scene = lockedOut(t, new Date(2026, 11, 23, 12, 0));
    mock.timers.tick(59 * 60_000);
    assert.equal(scene.opened, 0);
    mock.timers.tick(2 * 60_000);
    assert.equal(scene.opened, 1);
    mock.timers.tick(3 * 3_600_000);
    assert.equal(scene.opened, 1);
    assert.equal(wakeListeners(), ownedByOthers);
  } finally { mock.timers.reset(); }
});
