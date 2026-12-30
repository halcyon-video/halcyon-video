// The store, for someone listening to it. The case in hand, its back and the
// service list are all paint on a canvas, so a screen reader met three buttons
// and silence. One hidden line says what a sighted visitor sees; it changes
// only when that does. Nothing here speaks for the clerk.
import { sleevePageSpeech } from './sleeve-reader.ts';
import { canChangeService, getStreamingCheckoutMovie, getStreamingChoiceState, streamingAvailabilityText, type StreamingServiceChoiceState } from './streaming-checkout.ts';
import type { Movie } from './jellyfin.ts';
import type { StoreScene } from './three-scene.ts';

export function storeVoiceLine(mode: string, movie: Pick<Movie, 'title' | 'year' | 'overview'> | null, turned: boolean,
  choice: Pick<StreamingServiceChoiceState, 'services' | 'selectedIndex'> | null, availability: string): string {
  if (mode === 'walk-around') return 'On the shop floor.';
  if (mode === 'overview' || mode === 'library-select') return 'Looking over the whole store.';
  if (mode === 'checkout') return 'At the counter.';
  if (!movie || (mode !== 'inspect' && mode !== 'browse')) return '';
  const name = movie.year ? `${movie.title}, ${movie.year}` : movie.title;
  if (mode === 'browse') return `On the shelf: ${name}.`;
  if (choice) {
    const at = choice.services[choice.selectedIndex];
    return `Choose a service for ${movie.title}: ${at?.name ?? ''}, ${choice.selectedIndex + 1} of ${choice.services.length}.`;
  }
  if (!turned) return `In your hand: ${name}.`;
  return ['Back of the case.', movie.overview, availability && `${availability}.`].filter(Boolean).join(' ');
}

export function installStoreVoice(getScene: () => StoreScene | null): void {
  const line = document.createElement('div');
  line.id = 'store-voice'; line.setAttribute('role', 'status');
  line.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  document.body.append(line);
  window.setInterval(() => {
    const scene = getScene();
    if (!scene || document.hidden || scene.attractTour || document.getElementById('streaming-handoff')) return;
    const canvas = scene.renderer.domElement;
    if (!canvas.hasAttribute('aria-label')) {
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'A walk-in video store in 3D');
    }
    const movie = scene.getSelectedMovie();
    const rental = scene.mode === 'checkout' && getStreamingCheckoutMovie(scene);
    const text = rental
      ? 'At the counter. ' + rental.title + (rental.year ? ', ' + rental.year : '') + ' on ' + rental.streamingServiceName
        + (canChangeService(scene) ? '. Down to change service.' : '.')
      : scene.sleeveReader ? sleevePageSpeech(scene.sleeveReader) : storeVoiceLine(scene.mode, movie, scene.isFlipped, getStreamingChoiceState(scene),
      movie?.streaming ? streamingAvailabilityText(movie) : '');
    if (line.textContent !== text) line.textContent = text;
  }, 400);
}
