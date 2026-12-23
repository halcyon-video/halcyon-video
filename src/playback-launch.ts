// What happens when a film cannot start.
//
// By the time a launch finds out (no episode, a server that refuses the stream,
// a dropped connection) the store has already been put away for it: the walk
// out of the door ends on a white screen that only the player, or its closing,
// takes down again. A launch that just returns or rejects therefore leaves the
// viewer looking at white. Every launch goes through attemptLaunch, which puts
// the store back and says why.
//
// Free of app imports so tests can load it under `node --test`.

export interface LaunchAttempt {
  title: string;
  /** Opened behind the checkout animation, which ends with settleOwedLaunch(). */
  hidden: boolean;
  /** Has that animation already ended? */
  animationEnded: () => boolean;
  /** Put the store back on screen. */
  back: () => void;
  tell: (message: string) => void;
}

let owed: (() => void) | null = null;

/** Run one launch. Never rejects: whatever `open` throws is what the viewer
 *  is told, once nothing is left playing over it. */
export async function attemptLaunch(open: () => Promise<void>, attempt: LaunchAttempt): Promise<void> {
  owed = null;
  try {
    await open();
  } catch (e: any) {
    const settle = () => {
      owed = null;
      attempt.back();
      attempt.tell(`Couldn't start "${attempt.title}". ${e?.message ?? e}`);
    };
    // Mid-animation the store is still on screen and still being driven, so
    // the bad news waits for it to finish.
    if (attempt.hidden && !attempt.animationEnded()) owed = settle;
    else settle();
  }
}

/** The checkout animation ended: settle a launch that failed behind it.
 *  Returns whether there was one, i.e. whether there is nothing to reveal. */
export function settleOwedLaunch(): boolean {
  if (!owed) return false;
  owed();
  return true;
}
