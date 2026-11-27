// Display senders: each sends only the elements that changed and never clears between frames (a clear flashes a
// blank screen). The front and the back have one sender each, so the front never waits for the back.
import { device } from "@shared/device";
import type { El } from "./view.ts";

const report = (err: unknown) => console.error(`display: ${err instanceof Error ? err.message : String(err)}`);
let APP = "";

/** The name the app draws under. */
export function drawAs(id: string): void {
  APP = id;
}

/** A sender: `show` takes a frame builder, called when the frame is sent (a frame waiting behind a draw would be stale). */
export function sender(): (frame: () => El[]) => void {
  const sent: Record<string, string> = {};
  /** Ids already parked off-screen: checked without parsing their JSON again on every frame. */
  const parked: Record<string, true> = {};
  /** The last element object sent per id: the same object passed again is skipped without being serialized. */
  const lastEl: Record<string, El> = {};
  let pending: (() => El[]) | null = null;
  let drawing = false;

  async function flush(): Promise<void> {
    drawing = true;
    while (pending) {
      let frame: El[];
      try {
        frame = pending();
      } catch (err) {
        // A frame that fails to build must not leave the sender stuck with `drawing` set.
        report(err);
        pending = null;
        break;
      }
      pending = null;
      const out: El[] = [];
      const ids: Record<string, true> = {};
      for (const el of frame) {
        ids[el.id] = true;
        if (lastEl[el.id] === el) continue;
        lastEl[el.id] = el;
        const json = JSON.stringify(el);
        if (sent[el.id] !== json) {
          sent[el.id] = json;
          delete parked[el.id];
          out.push(el);
        }
      }
      // Elements that left the frame are parked off-screen, each keeping its type (the device refuses a type change).
      // They go first in the draw: the bar applies elements in order, so an old text never shows beside the new screen.
      for (const id in sent) {
        if (ids[id] || parked[id]) continue;
        const el = JSON.parse(sent[id]) as El;
        el.x = -4000;
        sent[id] = JSON.stringify(el);
        parked[id] = true;
        delete lastEl[id];
        out.unshift(el);
      }
      // The frame's first element leads the draw when it changed: a transition then covers the screen before anything under it moves.
      const lead = out.indexOf(frame[0]);
      if (lead > 0) out.unshift(...out.splice(lead, 1));
      if (out.length === 0) continue;
      try {
        await device.DisplayDraw({ application_name: APP, priority: 50, elements: out as never });
      } catch (err) {
        report(err);
        for (const id in sent) delete sent[id]; // resend everything next frame
        for (const id in parked) delete parked[id];
        for (const id in lastEl) delete lastEl[id];
      }
    }
    drawing = false;
  }

  return (frame) => {
    pending = frame;
    if (!drawing) void flush();
  };
}
