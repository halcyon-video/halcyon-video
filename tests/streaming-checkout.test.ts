import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Movie } from '../src/jellyfin.ts';
import {
  canChangeService, changeService, completeStreamingCheckout,
  getAvailableStreamingServices,
  streamingAvailabilityText,
  isStreamingChoiceActive,
  getStreamingChoiceState,
  getStreamingChoiceKey,
  startStreamingServiceChoice,
  stepStreamingServiceChoice,
  confirmStreamingServiceChoice,
  cancelStreamingServiceChoice,
  drawStreamingChoiceOverlays,
  drawStreamingChoiceBack,
  handleStreamingCaseHit,
  getStreamingCheckoutMovie,
  clearStreamingCheckoutMovie,
  setStreamingStockResolver,
  handleStreamingBackTap,
} from '../src/streaming-checkout.ts';

function createMockMovie(extra: Partial<Movie> = {}): Movie {
  return {
    id: 'streaming_netflix_1001',
    title: 'Inception',
    year: 2010,
    genres: ['Action', 'Sci-Fi'],
    director: 'Christopher Nolan',
    rating: 'PG-13',
    overview: 'A thief who steals corporate secrets through dream-sharing technology.',
    localPath: '',
    streaming: true,
    streamingServiceId: 'netflix',
    streamingServiceName: 'NETFLIX',
    streamingUrl: 'https://www.netflix.com/search?q=Inception',
    ...extra,
  };
}

function createMockScene(extra: Record<string, any> = {}) {
  const carriedTapes: Movie[] = [];
  const scene: any = {
    mode: 'inspect',
    pendingReturnDrop: [],
    hideHeroCases() {}, resetHeroFace() {}, updateColsCount() {}, updateCameraTarget() {},
    currentCameraPos: { copy() {} }, targetCameraPos: {},
    currentLookAt: { copy() {} }, targetLookAt: {},
    camera: { position: { copy() {} }, lookAt() {} },
    getSelectedMovie() { return null; },
    isFlipped: false,
    heroFace: 0,
    heroSpine: false,
    selectedBackCoverRegionIdx: -1,
    overviewStart: true,
    carried: {
      count: 0,
      take(movie: Movie) {
        carriedTapes.push(movie);
        this.count = carriedTapes.length;
        return 'ok';
      },
      topMovie() {
        return carriedTapes[carriedTapes.length - 1] ?? null;
      },
      clearAll() {
        carriedTapes.length = 0;
        this.count = 0;
      },
      drop(movieId?: string) {
        const idx = movieId != null
          ? carriedTapes.findIndex((m) => m.id === movieId)
          : carriedTapes.length - 1;
        if (idx === -1) return null;
        const [dropped] = carriedTapes.splice(idx, 1);
        this.count = carriedTapes.length;
        return dropped;
      },
      ids() {
        return carriedTapes.map((m) => m.id);
      },
    },
    ensureCarried() {
      return this.carried;
    },
    setCarryMode: () => {},
    getActiveSlotKey: () => 'slot-1',
    enterCheckout() {
      this.mode = 'checkout';
    },
    enterOverview() {
      this.mode = 'overview';
    },
    returnToEntrance() {
      this.mode = 'overview';
    },
    backAction() {
      if (this.mode === 'inspect') {
        cancelStreamingServiceChoice(this);
        this.mode = 'browse';
        this.isFlipped = false;
        this.heroFace = 0;
        this.heroSpine = false;
        this.onConsoleLog('[System] Returned to shelf browse.', 'system');
        return true;
      }
      if (this.mode === 'overview') {
        if (this.overviewStart) {
          if (this.onCounterTerminal) {
            this.onCounterTerminal();
            return true;
          }
          return true;
        }
        this.mode = 'library-select';
        if (this.onModeChange) this.onModeChange(this.mode);
        return true;
      }
      if (this.mode === 'checkout') {
        if (this.checkoutRunning) return true;
        const streamingMovie = getStreamingCheckoutMovie(this);
        if (streamingMovie) {
          if (typeof this.carried?.drop === 'function') this.carried.drop(streamingMovie.id);
          else this.carried?.clearAll(true);
          clearStreamingCheckoutMovie(this);
        }
        this.clerk?.releaseFromRegister?.();
        if (this.overviewStart) {
          this.enterOverview();
        } else {
          this.mode = 'library-select';
          if (this.onModeChange) this.onModeChange(this.mode);
          this.updateCameraTarget?.();
        }
        this.onConsoleLog('[System] Left the checkout counter.', 'system');
        return true;
      }
      return false;
    },
    whiteoutEl: () => null,
    requestRender: () => {},
    onConsoleLog: () => {},
    ...extra,
  };
  return scene;
}

test('getAvailableStreamingServices: resolves single service from movie', () => {
  const movie = createMockMovie({
    streamingServiceId: 'prime',
    streamingServiceName: 'AMAZON PRIME VIDEO',
    streamingUrl: 'https://www.amazon.com/gp/video',
  });
  const services = getAvailableStreamingServices(movie);
  assert.equal(services.length, 1);
  assert.equal(services[0].id, 'prime');
  assert.equal(services[0].name, 'AMAZON PRIME VIDEO');
  assert.equal(services[0].url, 'https://www.amazon.com/gp/video');
});

test('getAvailableStreamingServices: merges multiple services matching title across stock', () => {
  const stock: Movie[] = [
    createMockMovie({
      tmdbId: 1001,
      title: 'Dune',
      year: 2021,
      streamingServiceId: 'max',
      streamingServiceName: 'MAX',
      streamingUrl: 'https://play.max.com',
    }),
    createMockMovie({
      tmdbId: 1001,
      title: 'Dune',
      year: 2021,
      streamingServiceId: 'hulu',
      streamingServiceName: 'HULU',
      streamingUrl: 'https://www.hulu.com',
    }),
  ];
  setStreamingStockResolver(() => stock);
  try {
    const movie = createMockMovie({
      tmdbId: 1001,
      title: 'Dune',
      year: 2021,
      streamingServiceId: 'netflix',
      streamingServiceName: 'NETFLIX',
    });
    const services = getAvailableStreamingServices(movie);
    assert.equal(services.length, 3);
    assert.equal(services[0].id, 'netflix');
    assert.equal(services[1].id, 'max');
    assert.equal(services[2].id, 'hulu');
  } finally {
    setStreamingStockResolver(() => []);
  }
});

test('getAvailableStreamingServices: resolves services directly from movie.streamingServices array', () => {
  const movie = createMockMovie({
    streamingServices: [
      { id: 'netflix', name: 'Netflix', url: 'https://netflix.com' },
      { id: 'prime', name: 'Prime Video', url: 'https://primevideo.com' },
    ],
  });
  const services = getAvailableStreamingServices(movie);
  assert.equal(services.length, 2);
  assert.equal(services[0].id, 'netflix');
  assert.equal(services[1].id, 'prime');
});

test('getAvailableStreamingServices: returns empty array when no services are available', () => {
  const movie = createMockMovie({
    streamingServiceId: undefined,
    streamingServiceName: undefined,
    streamingUrl: undefined,
    streamingServices: undefined,
  });
  const services = getAvailableStreamingServices(movie);
  assert.deepEqual(services, []);
});

test('startStreamingServiceChoice: aborts and logs notification when movie has no available streaming services', () => {
  const scene = createMockScene();
  let loggedMsg = '';
  let loggedCategory = '';
  scene.onConsoleLog = (msg: string, cat?: string) => {
    loggedMsg = msg;
    loggedCategory = cat ?? '';
  };
  const movie = createMockMovie({
    streamingServiceId: undefined,
    streamingServiceName: undefined,
    streamingUrl: undefined,
    streamingServices: undefined,
  });

  const result = startStreamingServiceChoice(scene, movie);
  assert.equal(result, false);
  assert.equal(isStreamingChoiceActive(movie), false);
  assert.equal(scene.isFlipped, false);
  assert.equal(getStreamingChoiceState(scene), null);
  assert.equal(loggedMsg, '[System] No streaming services currently available for this title.');
  assert.equal(loggedCategory, 'system');
});

test('service choice lifecycle: start, step, confirm, cancel', () => {
  const scene = createMockScene();
  const movie = createMockMovie({
    streamingServiceId: 'netflix',
    streamingServiceName: 'NETFLIX',
  });

  // 1. Initial state
  assert.equal(isStreamingChoiceActive(movie), false);
  assert.equal(getStreamingChoiceKey(movie), '');

  // 2. Start service choice flips case to back
  const started = startStreamingServiceChoice(scene, movie);
  assert.equal(started, true);
  assert.equal(isStreamingChoiceActive(movie), true);
  assert.equal(scene.isFlipped, true);
  assert.equal(scene.heroFace, 2);

  const state = getStreamingChoiceState(scene);
  assert.ok(state);
  assert.equal(state.selectedIndex, 0);
  assert.ok(getStreamingChoiceKey(movie).startsWith('streaming_choice_0_'));

  // Manually append a second service to test stepping
  state.services.push({ id: 'prime', name: 'AMAZON PRIME VIDEO' });

  // 3. Step forward
  assert.equal(stepStreamingServiceChoice(scene, 1), true);
  assert.equal(state.selectedIndex, 1);
  assert.ok(getStreamingChoiceKey(movie).startsWith('streaming_choice_1_'));

  // Step with modulo wrap-around
  assert.equal(stepStreamingServiceChoice(scene, 1), true);
  assert.equal(state.selectedIndex, 0);

  // 4. Cancel service choice restores case to front
  assert.equal(cancelStreamingServiceChoice(scene), true);
  assert.equal(isStreamingChoiceActive(movie), false);
  assert.equal(scene.isFlipped, false);
  assert.equal(scene.heroFace, 0);

  // 5. Confirm service choice takes tape and flies to counter
  startStreamingServiceChoice(scene, movie);
  assert.equal(confirmStreamingServiceChoice(scene), true);
  assert.equal(isStreamingChoiceActive(movie), false);
  assert.equal(scene.mode, 'checkout');
  assert.equal(scene.carried.count, 1);
  assert.equal(getStreamingCheckoutMovie(scene)?.id, movie.id);
});

test('drawStreamingChoiceOverlays: renders plain black text service list without logos or badges', () => {
  const calls: { text: string; x: number; y: number; font?: string; fillStyle?: string }[] = [];
  const fakeCtx: any = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    fillText: (text: string, x: number, y: number) => {
      calls.push({ text, x, y, font: fakeCtx.font, fillStyle: fakeCtx.fillStyle });
    },
    textAlign: 'left',
    textBaseline: 'top',
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const movie = createMockMovie({ title: 'The Matrix' });
  const layout: any = { dvd2003: false, standardVhs: true };

  drawStreamingChoiceOverlays(fakeCtx, layout, movie);

  // Assert title is drawn
  assert.ok(calls.some((c) => c.text === 'THE MATRIX'));
  // Assert header is drawn
  assert.ok(calls.some((c) => c.text === 'CHECKOUT — SELECT SERVICE'));
  // Assert selected row has plain text cursor
  assert.ok(calls.some((c) => c.text.startsWith('▶  ')));
  // Assert instructions are drawn
  assert.ok(calls.some((c) => c.text === 'OK TO CONFIRM  •  BACK TO CANCEL'));
  // Confirm standard print ink (black) is used
  assert.equal(fakeCtx.fillStyle, '#211d19');
});

test('handleStreamingBackTap: selects service row on tap and confirms on second tap', () => {
  const scene = createMockScene();
  const movie = createMockMovie({
    streamingServiceId: 'netflix',
    streamingServiceName: 'NETFLIX',
  });

  startStreamingServiceChoice(scene, movie);
  const state = getStreamingChoiceState(scene)!;
  state.services.push({ id: 'prime', name: 'AMAZON PRIME VIDEO' });

  // Simulate draw to register serviceRowRegions
  const fakeCtx: any = {
    save: () => {}, restore: () => {}, beginPath: () => {},
    moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fillText: () => {},
  };
  drawStreamingChoiceOverlays(fakeCtx, { dvd2003: false }, movie);

  // Row 0 is at y≈230-258, Row 1 is at y≈258-286 on a 768-high canvas.
  // In UV coordinates: uv.y = 1 - (canvasY / 768).
  // For canvasY = 270 (row 1): uv.y = 1 - 270/768 ≈ 0.648.
  const uvRow1 = { x: 0.5, y: 1 - 270 / 768 } as any;

  // First tap selects row 1
  assert.equal(handleStreamingBackTap(scene, uvRow1), true);
  assert.equal(state.selectedIndex, 1);

  // Second tap on already selected row 1 confirms the choice
  assert.equal(handleStreamingBackTap(scene, uvRow1), true);
  assert.equal(scene.mode, 'checkout');
});

test('clearStreamingCheckoutMovie: removes movie from checkoutMovies and drops it from scene.carried', () => {
  const scene = createMockScene();
  const movie = createMockMovie({ id: 'streaming_101', title: 'The Matrix' });

  startStreamingServiceChoice(scene, movie);
  confirmStreamingServiceChoice(scene);
  assert.equal(scene.carried.count, 1);
  assert.equal(getStreamingCheckoutMovie(scene)?.id, movie.id);

  clearStreamingCheckoutMovie(scene);
  assert.equal(getStreamingCheckoutMovie(scene), null);
  assert.equal(scene.carried.count, 0);
});

test('clearStreamingCheckoutMovie: preserves existing physical rental tapes in carried stack', () => {
  const scene = createMockScene();
  const physicalMovie = createMockMovie({ id: 'physical_tape_1', title: 'Jurassic Park', streaming: false });
  const streamingMovie = createMockMovie({ id: 'streaming_202', title: 'Interstellar', streaming: true });

  // Player picks up a physical rental tape first
  scene.carried.take(physicalMovie);
  assert.equal(scene.carried.count, 1);

  // Player initiates streaming checkout
  startStreamingServiceChoice(scene, streamingMovie);
  confirmStreamingServiceChoice(scene);
  assert.equal(scene.carried.count, 2);
  assert.equal(getStreamingCheckoutMovie(scene)?.id, streamingMovie.id);

  // Clearing streaming checkout drops ONLY the streaming movie
  clearStreamingCheckoutMovie(scene);
  assert.equal(getStreamingCheckoutMovie(scene), null);
  assert.equal(scene.carried.count, 1);
  assert.equal(scene.carried.topMovie()?.id, physicalMovie.id);
});

test('clearStreamingCheckoutMovie: falls back to clearAll when drop is not available on carried', () => {
  const carriedTapes: Movie[] = [];
  const scene = createMockScene({
    carried: {
      count: 0,
      take(movie: Movie) {
        carriedTapes.push(movie);
        this.count = carriedTapes.length;
        return 'ok';
      },
      topMovie() {
        return carriedTapes[carriedTapes.length - 1] ?? null;
      },
      clearAll() {
        carriedTapes.length = 0;
        this.count = 0;
      },
      // Note: no drop method provided
    },
  });
  const movie = createMockMovie({ id: 'streaming_303', title: 'Memento' });

  startStreamingServiceChoice(scene, movie);
  confirmStreamingServiceChoice(scene);
  assert.equal(scene.carried.count, 1);
  assert.equal(getStreamingCheckoutMovie(scene)?.id, movie.id);

  clearStreamingCheckoutMovie(scene);
  assert.equal(getStreamingCheckoutMovie(scene), null);
  assert.equal(scene.carried.count, 0);
});

test('backAction: backing out of checkout counter drops streaming movie from carried stack while preserving physical tapes', () => {
  const scene = createMockScene();
  const physicalMovie = createMockMovie({ id: 'physical_tape_1', title: 'Blade Runner', streaming: false });
  const streamingMovie = createMockMovie({ id: 'streaming_404', title: 'Alien', streaming: true });

  // Player has a physical tape
  scene.carried.take(physicalMovie);
  assert.equal(scene.carried.count, 1);

  // Player chooses streaming movie and flies to counter
  startStreamingServiceChoice(scene, streamingMovie);
  confirmStreamingServiceChoice(scene);
  assert.equal(scene.mode, 'checkout');
  assert.equal(scene.carried.count, 2);
  assert.equal(getStreamingCheckoutMovie(scene)?.id, streamingMovie.id);

  // Player backs out of the checkout counter
  const handled = scene.backAction();
  assert.equal(handled, true);
  assert.equal(scene.mode, 'overview');
  assert.equal(getStreamingCheckoutMovie(scene), null);
  // Physical tape is preserved, streaming movie is removed!
  assert.equal(scene.carried.count, 1);
  assert.equal(scene.carried.topMovie()?.id, physicalMovie.id);
});

test('backAction: backing out of inspect mode cancels active streaming service choice state', () => {
  const scene = createMockScene();
  const streamingMovie = createMockMovie({ id: 'streaming_501', title: 'Arrival', streaming: true });

  startStreamingServiceChoice(scene, streamingMovie);
  assert.equal(isStreamingChoiceActive(streamingMovie), true);
  assert.equal(scene.isFlipped, true);

  const handled = scene.backAction();
  assert.equal(handled, true);
  assert.equal(scene.mode, 'browse');
  assert.equal(isStreamingChoiceActive(streamingMovie), false);
  assert.equal(scene.isFlipped, false);

  // Re-inspecting that movie later starts fresh without stale choice state
  scene.mode = 'inspect';
  assert.equal(isStreamingChoiceActive(streamingMovie), false);
});

test('case flip: toggling case back to front cancels active streaming choice', () => {
  const scene = createMockScene();
  const streamingMovie = createMockMovie({ id: 'streaming_502', title: 'Ex Machina', streaming: true });

  startStreamingServiceChoice(scene, streamingMovie);
  assert.equal(isStreamingChoiceActive(streamingMovie), true);
  assert.equal(scene.isFlipped, true);

  // Simulate toggleFlip on a noRentalCase slot
  scene.isFlipped = !scene.isFlipped;
  if (!scene.isFlipped && isStreamingChoiceActive(streamingMovie)) {
    cancelStreamingServiceChoice(scene);
  }
  assert.equal(isStreamingChoiceActive(streamingMovie), false);
  assert.equal(scene.isFlipped, false);
});

test('mobileStoreTap: switching slots or touching outside cancels active streaming choice', () => {
  const scene = createMockScene();
  const streamingMovie = createMockMovie({ id: 'streaming_503', title: 'Her', streaming: true });

  startStreamingServiceChoice(scene, streamingMovie);
  assert.equal(isStreamingChoiceActive(streamingMovie), true);
  assert.equal(scene.mode, 'inspect');

  // Simulate mobileStoreTap resolving a picked slot and exiting inspect mode
  cancelStreamingServiceChoice(scene);
  scene.mode = 'browse';

  assert.equal(isStreamingChoiceActive(streamingMovie), false);
  assert.equal(scene.mode, 'browse');
});



test('store service face shares its scaled row coordinates with pointer selection', () => {
  const scene = createMockScene();
  const movie = createMockMovie();
  const texts: string[] = [];
  const scales: number[][] = [];
  const fills: any[] = [];
  const ctx: any = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    scale: (...v: number[]) => scales.push(v),
    fillRect: (...v: number[]) => fills.push([ctx.fillStyle, ...v]),
    fillText: (text: string) => texts.push(text) };
  assert.equal(drawStreamingChoiceBack(ctx, 640, 960, movie), false);
  assert.deepEqual(texts, [], 'ordinary inspection keeps service names hidden');
  startStreamingServiceChoice(scene, movie);
  getStreamingChoiceState(scene)!.services.push({ id: 'prime', name: 'AMAZON PRIME VIDEO' });
  assert.equal(drawStreamingChoiceBack(ctx, 640, 960, movie), true);
  assert.deepEqual(scales, [[640 / 480, 960 / 768]]);
  assert.deepEqual(fills, [['#f3eadb', 0, 0, 640, 960]]);
  assert.ok(texts.includes('CHECKOUT — SELECT SERVICE'));
  assert.ok(texts.some(text => text.includes('AMAZON PRIME VIDEO')));
  const front: any = { visible: true }, rental: any = { visible: true };
  scene.heroFrontMesh = front; scene.heroBackMesh = rental;
  const hit: any = { object: rental, face: { materialIndex: 5 }, uv: { x: .5, y: 1 - 250 / 768 } };
  assert.equal(handleStreamingCaseHit(scene, hit), true);
  assert.equal(getStreamingChoiceState(scene)!.selectedIndex, 1);
  assert.equal(handleStreamingCaseHit(scene, { ...hit, uv: { x: .5, y: .99 } }), true,
    'blank back space is consumed before actor handling');
  for (const invalid of [
    { ...hit, face: { materialIndex: 4 } }, { ...hit, uv: undefined },
    { ...hit, object: { visible: true } }, { ...hit, object: front },
  ]) assert.equal(handleStreamingCaseHit(scene, invalid), false);
  rental.visible = false;
  assert.equal(handleStreamingCaseHit(scene, hit), false);
  rental.visible = true;
  scene.isFlipped = false;
  assert.equal(handleStreamingCaseHit(scene, hit), false);
  scene.isFlipped = true;
  assert.equal(handleStreamingCaseHit(scene, { ...hit, object: rental }), true);
  assert.equal(scene.mode, 'checkout');
  assert.equal(movie.streamingServiceId, 'prime');
});

test('cancel removes the service face and prevents stale case taps', () => {
  const scene = createMockScene(), movie = createMockMovie();
  startStreamingServiceChoice(scene, movie);
  cancelStreamingServiceChoice(scene);
  assert.equal(drawStreamingChoiceBack({} as any, 640, 960, movie), false);
  assert.equal(handleStreamingCaseHit(scene, { object: {} } as any), false);
});


test('settled service faces repaint on start, arrow selection, row selection and cancel', () => {
  const paints: (number | null)[] = [];
  const scene = createMockScene();
  scene.updateBackCoverHighlight = () => paints.push(getStreamingChoiceState(scene)?.selectedIndex ?? null);
  const movie = createMockMovie({ streamingServices: [
    { id: 'netflix', name: 'NETFLIX' }, { id: 'prime', name: 'PRIME' },
  ] });
  startStreamingServiceChoice(scene, movie);
  stepStreamingServiceChoice(scene, 1);
  const ctx: any = {save(){},restore(){},fillRect(){},scale(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}};
  drawStreamingChoiceBack(ctx, 640, 960, movie);
  handleStreamingBackTap(scene, { x: .5, y: 1-220/768 } as any);
  cancelStreamingServiceChoice(scene);
  assert.deepEqual(paints, [0, 1, 0, null]);
});

test('backAction: backing out of overview mode opens counter terminal', () => {
  let terminalOpened = false;
  const scene = createMockScene({
    mode: 'overview',
    overviewStart: true,
    onCounterTerminal: () => { terminalOpened = true; },
  });

  const handled = scene.backAction();
  assert.equal(handled, true);
  assert.equal(terminalOpened, true);
});


test('ordinary case metadata lists provider names before checkout and deduplicates them', () => {
  setStreamingStockResolver(() => []);
  const movie = createMockMovie({streamingServices: [
    {id: 'netflix', name: 'Netflix'}, {id: 'disney', name: 'Disney+'},
  ]});
  assert.equal(isStreamingChoiceActive(movie), false);
  assert.equal(streamingAvailabilityText(movie), 'AVAILABLE ON: NETFLIX · DISNEY+');
  assert.equal(streamingAvailabilityText(createMockMovie({streaming: false, streamingServiceId: undefined})), '');
});


test('streaming handoff occurs at exit completion, keeps physical tapes, and runs once', () => {
  const scene = createMockScene(), movie = createMockMovie();
  const physical = createMockMovie({ id: 'physical-tape', streaming: false });
  scene.carried.take(physical);
  const navigations: string[] = [];
  const elements: any[] = [];
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, getElementById: () => null,
    body: { append: () => {} },
    createElement: (tagName: string) => {
      const element: any = { tagName, setAttribute() {}, addEventListener() {},
        append() {}, showModal() {}, focus() {} };
      elements.push(element); return element;
    },
  }});
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { assign: (url: string) => navigations.push(url) }, addEventListener() {} } });
  try {
    startStreamingServiceChoice(scene, movie);
    confirmStreamingServiceChoice(scene);
    assert.deepEqual(navigations, [], 'choosing a provider must only reach the counter');
    scene.checkoutRunning = true;
    scene.checkoutExit = { start: 0, ids: [] };
    assert.equal(completeStreamingCheckout(scene), true);
    assert.deepEqual(navigations, [], 'checkout must preserve the store page');
    const link = elements.find(element => element.tagName === 'a');
    assert.equal(link.href, movie.streamingUrl);
    assert.equal(link.target, '_blank');
    assert.equal(link.rel, 'noopener noreferrer');
    assert.deepEqual(scene.carried.ids(), [physical.id]);
    assert.equal(scene.checkoutRunning, false);
    assert.equal(scene.checkoutExit, null);
    assert.equal(scene.mode, 'browse');
    assert.equal(completeStreamingCheckout(scene), false);
    assert.equal(elements.filter(element => element.tagName === 'dialog').length, 1);
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('printed metadata window keeps all service rows inside it and preserves cropped touch targets', () => {
  const scene = createMockScene(), movie = createMockMovie();
  startStreamingServiceChoice(scene, movie);
  const state = getStreamingChoiceState(scene)!;
  state.services = Array.from({length:8}, (_, i) => ({id:'service-'+i,name:'SERVICE '+i,url:'https://example.com/'+i}));
  const labels: {text:string,x:number,y:number}[] = [];
  const ctx: any = {save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
    fillText(text:string,x:number,y:number){labels.push({text,x,y})}};
  drawStreamingChoiceOverlays(ctx, {imgH:683,back:[0,.05,.5,.95],window:{x:60,y:140,width:300,bottom:389}}, movie);
  assert.ok(labels.every(label => label.x === 60 && label.y >= 140 && label.y < 389));
  const service = labels.find(label => label.text.includes('SERVICE 6'))!;
  assert.ok(service);
  assert.equal(handleStreamingBackTap(scene, {x:.25,y:1-(service.y/683-.05)/.9} as any),true);
  assert.equal(state.selectedIndex,6);
  cancelStreamingServiceChoice(scene);
});


test('a filmed streaming checkout returns to browsing without leaving the recorder', () => {
  const scene = createMockScene({ reelMode: true }), movie = createMockMovie();
  const physical = createMockMovie({ id: 'physical-tape', streaming: false });
  scene.carried.take(physical);
  const navigations: string[] = [];
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true,
    value: { location: { assign: (url: string) => navigations.push(url) } } });
  try {
    startStreamingServiceChoice(scene, movie);
    confirmStreamingServiceChoice(scene);
    scene.checkoutRunning = true;
    scene.checkoutExit = { start: 0, ids: [] };
    assert.equal(completeStreamingCheckout(scene), true);
    assert.deepEqual(navigations, [], 'provider departure would destroy the active take');
    assert.deepEqual(scene.carried.ids(), [physical.id]);
    assert.equal(scene.mode, 'overview');
    assert.equal(scene.checkoutRunning, false);
    assert.equal(scene.checkoutExit, null);
    assert.equal(getStreamingCheckoutMovie(scene), null);
    assert.equal(completeStreamingCheckout(scene), false);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});


test('a cached Netflix search becomes an exact title link before carrying the movie to checkout', () => {
  const scene = createMockScene();
  const movie = createMockMovie({ tmdbId: 860508, title: 'The Whisper Man',
    streamingUrl: 'https://www.netflix.com/search?q=The%20Whisper%20Man' });
  assert.equal(startStreamingServiceChoice(scene, movie), true);
  assert.equal(confirmStreamingServiceChoice(scene), true);
  assert.equal(movie.streamingUrl, 'https://www.netflix.com/title/81278442');
  assert.equal(getStreamingCheckoutMovie(scene), movie);
});

test('a rejected streaming pickup preserves the service choice and the existing carried movie', () => {
  for (const verdict of ['full', 'duplicate']) {
    const messages: string[] = [];
    const scene = createMockScene({onConsoleLog: (message: string) => messages.push(message)});
    const physical = createMockMovie({id: 'already-carried', streaming: false});
    scene.carried.take(physical);
    const take = scene.carried.take.bind(scene.carried);
    scene.carried.take = () => verdict;
    const movie = createMockMovie({streamingServices: [
      {id: 'netflix', name: 'NETFLIX', url: 'https://www.netflix.com/title/1'},
      {id: 'prime', name: 'PRIME', url: 'https://www.amazon.com/gp/video'},
    ]});
    const original = {id: movie.streamingServiceId, name: movie.streamingServiceName, url: movie.streamingUrl};
    startStreamingServiceChoice(scene, movie);
    stepStreamingServiceChoice(scene, 1);
    assert.equal(confirmStreamingServiceChoice(scene), false);
    assert.equal(scene.mode, 'inspect');
    assert.equal(scene.isFlipped, true);
    assert.equal(getStreamingChoiceState(scene)?.selectedIndex, 1);
    assert.equal(isStreamingChoiceActive(movie), true);
    assert.equal(getStreamingCheckoutMovie(scene), null);
    assert.deepEqual(scene.carried.ids(), [physical.id]);
    assert.deepEqual({id: movie.streamingServiceId, name: movie.streamingServiceName, url: movie.streamingUrl}, original);
    assert.ok(messages.at(-1)?.includes(verdict === 'full' ? 'hands are full' : 'already carrying'));
    scene.carried.take = take;
    assert.equal(confirmStreamingServiceChoice(scene), true, 'choice remains usable after the visitor makes room');
    assert.equal(scene.mode, 'checkout');
    clearStreamingCheckoutMovie(scene);
  }
});

test('service taps require the printed row width in a cropped back panel', () => {
  const scene = createMockScene(), movie = createMockMovie();
  startStreamingServiceChoice(scene, movie);
  getStreamingChoiceState(scene)!.services.push({id: 'prime', name: 'PRIME'});
  const ctx: any = {save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}};
  drawStreamingChoiceOverlays(ctx, {imgW: 1024, imgH: 683, back: [.1,.05,.6,.95],
    window: {x: 160, y: 140, width: 300, bottom: 389}}, movie);
  const y = 1 - (300 / 683 - .05) / .9;
  for (const x of [0, (159 / 1024 - .1) / .5, (461 / 1024 - .1) / .5, 1]) {
    assert.equal(handleStreamingBackTap(scene, {x, y} as any), false);
    assert.equal(getStreamingChoiceState(scene)?.selectedIndex, 0);
    assert.equal(scene.mode, 'inspect');
  }
  const x = (300 / 1024 - .1) / .5;
  assert.equal(handleStreamingBackTap(scene, {x, y} as any), true);
  assert.equal(getStreamingChoiceState(scene)?.selectedIndex, 1);
  assert.equal(handleStreamingBackTap(scene, {x, y} as any), true);
  assert.equal(scene.mode, 'checkout');
  clearStreamingCheckoutMovie(scene);
});

test('changing service reopens the marked row and leaves unrelated rentals alone', () => {
  const movie = createMockMovie({ streamingServices: [
    { id: 'netflix', name: 'Netflix', url: 'https://www.netflix.com/title/1' },
    { id: 'prime', name: 'Prime', url: 'https://example.com/title/2' },
  ] });
  const scene = createMockScene({ slotsByPosition: new Map([['slot-1', { movie }]]) });
  const local = createMockMovie({ id: 'local', streaming: false });
  scene.carried.take(local);
  startStreamingServiceChoice(scene, movie);
  stepStreamingServiceChoice(scene, 1);
  confirmStreamingServiceChoice(scene);
  assert.equal(canChangeService(scene), true);
  assert.equal(changeService(scene), true);
  assert.deepEqual(scene.carried.ids(), [local.id]);
  assert.equal(getStreamingCheckoutMovie(scene), null);
  assert.equal(getStreamingChoiceState(scene)?.selectedIndex, 1);
  assert.equal(scene.isFlipped, true);
  assert.equal(scene.mode, 'inspect');
  assert.equal(changeService(scene), false);
  stepStreamingServiceChoice(scene, -1);
  assert.equal(confirmStreamingServiceChoice(scene), true);
  assert.equal(getStreamingCheckoutMovie(scene)?.streamingServiceId, 'netflix');
  assert.deepEqual(scene.carried.ids(), [local.id, movie.id]);
  scene.checkoutRunning = true;
  assert.equal(changeService(scene), false);
  scene.checkoutRunning = false;
  scene.slotsByPosition.clear();
  assert.equal(changeService(scene), false);
  assert.equal(scene.mode, 'checkout');
  scene.backAction();
  assert.deepEqual(scene.carried.ids(), [local.id]);
});

test('a single service has no dead change action', () => {
  const movie = createMockMovie();
  const scene = createMockScene({ slotsByPosition: new Map([['slot-1', { movie }]]) });
  startStreamingServiceChoice(scene, movie);
  confirmStreamingServiceChoice(scene);
  assert.equal(canChangeService(scene), false);
  assert.equal(changeService(scene), false);
  assert.equal(getStreamingCheckoutMovie(scene), movie);
  clearStreamingCheckoutMovie(scene);
});

test('distinct catalog ids beat a matching title and year when combining watch options', () => {
  const target = createMockMovie({ tmdbId: 8 });
  const other = createMockMovie({ tmdbId: 9, streamingServiceId: 'max', streamingServiceName: 'MAX' });
  assert.deepEqual(getAvailableStreamingServices(target, [other]).map(s => s.id), ['netflix']);
  assert.deepEqual(getAvailableStreamingServices(target, [{ ...other, tmdbId: undefined }]).map(s => s.id), ['netflix', 'max']);
});
