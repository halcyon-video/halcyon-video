// What the settings drawer's Connection rows leave behind when it closes.
//
// The rows write the legacy singleton keys (jellyfin_url, jellyfin_username),
// but every request reads the connected-source list (media-sources.ts). Until
// the two are brought together here, an address or password typed in the
// drawer is accepted, the store restarts, and it goes on talking to the old
// server with the old token.
import {
  addMediaSource,
  labelForUrl,
  listMediaSources,
  sameServer,
} from './media-sources.ts';
import type { MediaSourceProvider } from './providers/media-source-provider.ts';

export interface ConnectionEdits {
  /** Typed this session, held in memory only. Null when it wasn't touched. */
  password: string | null;
  /** The address or username changed, so the saved session no longer applies. */
  authReset: boolean;
}

/** Stands in for the token of a server nobody has signed in to yet: a source
 *  needs one to stay listed, and the old server's must not go to a new host. */
const SIGNED_OUT_TOKEN = 'signed-out';

function dropSession(): void {
  localStorage.removeItem('jellyfin_token');
  localStorage.removeItem('jellyfin_userid');
}

/** Bring the primary source in line with the edited rows, signing in when a
 *  password was typed. Never throws: a failed sign-in leaves the store signed
 *  out, which boots into the login screen. */
export async function settleConnectionEdits(
  edits: ConnectionEdits,
  provider: Pick<MediaSourceProvider, 'id' | 'normalizeServerAddress' | 'authenticate'>,
  log: (msg: string) => void,
): Promise<void> {
  const typedUrl = localStorage.getItem('jellyfin_url');
  const username = localStorage.getItem('jellyfin_username');
  const url = typedUrl ? provider.normalizeServerAddress(typedUrl) : '';
  const primary = listMediaSources()[0];
  const pointPrimaryAt = (token: string, userId: string, userName?: string): void => {
    addMediaSource({
      id: primary?.id,
      kind: primary?.kind ?? provider.id,
      url,
      token,
      userId,
      userName,
      name: primary && sameServer(primary.url, url) ? primary.name : labelForUrl(url),
    });
  };

  if (edits.password && url && username) {
    try {
      const session = await provider.authenticate(url, { username, password: edits.password });
      pointPrimaryAt(session.accessToken, session.userId, session.userName);
      localStorage.setItem('jellyfin_last_userid', session.userId);
      log('[Settings] Re-authenticated with the new credentials.');
      return;
    } catch (e: any) {
      log(`[Settings] Re-auth failed (${e?.message ?? e}) — boot will show the login screen.`);
    }
  } else if (!edits.authReset) {
    return; // Jellyseerr/Romm and the like: a plain reload
  }
  // Retarget the source even without a session, so signing in refreshes it in
  // place instead of adding the new server beside the old one.
  if (primary && url && !sameServer(primary.url, url)) pointPrimaryAt(SIGNED_OUT_TOKEN, '');
  dropSession();
}
