// How often to draw on a phone. A 120 Hz screen drawn 60 times a second looks smooth, stays cool and never has to slow down;
// menus are fine with 30, and a paused race with less. On computers nothing of this is used.
export const PACE = { race: 60, menu: 30, still: 10 };
export class Pacer {
  constructor() { this.gaps = []; this.screen = 1000 / 60; this.count = 0; this.last = 0; }
  // the time between two pictures on this screen, from the quick ones among the last hundred
  see(now) {
    const gap = now - this.last;
    this.last = now;
    if (gap < 3 || gap > 60) return;
    this.gaps.push(gap);
    if (this.gaps.length < 100) return;
    this.gaps.sort((a, b) => a - b);
    this.screen = Math.min(1000 / 60, this.gaps[30]);
    this.gaps.length = 0;
  }
  // kind: 'race', 'menu' or 'still'. Only whole steps of the screen, so the pictures come evenly: 90 Hz stays 90, 120 becomes 60, 144 becomes 72
  every(kind, save = true) { return kind === 'race' && !save ? 1 : Math.max(1, Math.floor(1030 / PACE[kind] / this.screen)); }
  due(now, kind, save = true) {
    this.see(now);
    if (++this.count < this.every(kind, save)) return false;
    this.count = 0;
    return true;
  }
}
