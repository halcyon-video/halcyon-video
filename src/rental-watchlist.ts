import type { Movie } from './providers/media-source-provider';
import { providerForSource } from './providers/active-provider';
import { connectionForTitle } from './media-sources';
import { isDemoMode } from './demo-mode';

// Bind the choice to the film and its original server when the visitor
// reaches the counter. A removed server must never fall back to a different
// server which happens to use the same numeric library key.
export function rentalWatchlist(movie: Movie): (() => Promise<void>) | null {
  if (isDemoMode || movie.streaming || movie.discovery || movie.game || movie.collectionGap ||
      movie.comingSoon || movie.isSeries || !movie.id) return null;
  const connection = connectionForTitle(movie);
  if (!connection?.token || !connection.url ||
      (movie.sourceId && connection.source.id !== movie.sourceId)) return null;
  const provider = providerForSource(connection.source);
  if (!provider.capabilities.rentalWatchlist || !provider.saveRental) return null;
  const { source, url, token } = connection;
  return async () => {
    const current = connectionForTitle(movie);
    if (!current || current.source.id !== source.id || current.source.kind !== source.kind ||
        current.url !== url || current.token !== token) throw Error('The film’s server has changed.');
    await provider.saveRental!(url, current.session, movie.id);
  };
}
