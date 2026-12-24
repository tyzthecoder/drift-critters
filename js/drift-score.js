// Drift Challenge: reward fast, controlled slides along fresh track, not donuts or reversing.
// Only banked points count; a hard collision or rescue loses the unbanked chain.
export const DRIFT_RULES = { minimumSpeed: 10, minimumAngle: 0.20, grace: 1.0, maxMultiplier: 5 };

export class DriftScore {
  constructor(startProgress = 0) {
    this.frontier = startProgress;
    this.score = 0;
    this.pending = 0;
    this.chainTime = 0;
    this.idle = 0;
    this.bestChain = 0;
    this.driftTime = 0;
    this.banked = 0;
    this.lost = 0;
    this.laps = [];
    this.lapBase = 0;
  }

  get multiplier() { return Math.min(DRIFT_RULES.maxMultiplier, 1 + Math.floor(this.chainTime / 1.7)); }
  get chainPoints() { return Math.floor(this.pending); }

  step(car, progress, dt, valid = true) {
    const fresh = Math.max(0, progress - this.frontier);
    // Keep a high-water mark even when not drifting: backtracking can't farm points.
    this.frontier = Math.max(this.frontier, progress);
    const clean = car.spinLeft <= 0 && car.carryLeft <= 0 && car.rough < 0.65;
    if (!clean || !valid) { this.breakChain(); return; }
    const angle = Math.abs(car.slip);
    if (car.drifting && car.grounded && car.speed >= DRIFT_RULES.minimumSpeed && angle >= DRIFT_RULES.minimumAngle && fresh > 0) {
      this.idle = 0;
      this.chainTime += dt;
      this.driftTime += dt;
      const distance = Math.min(fresh, car.speed * dt * 2); // the inside of a corner is a shorter way round: it still earns the whole corner
      this.pending += distance * (3 + 5 * Math.min(1, angle / 0.75)) * this.multiplier;
    } else if (this.pending > 0 && (car.grounded || car.airTime < 0.25)) { // a real jump keeps the chain waiting, a drift hop doesn't
      this.idle += dt;
      if (this.idle >= DRIFT_RULES.grace) this.bank();
    }
  }

  bank() {
    if (this.pending > 0) {
      const points = this.chainPoints;
      this.score += points;
      this.bestChain = Math.max(this.bestChain, points);
      this.banked++;
    }
    this.resetChain();
  }

  breakChain() {
    if (this.pending > 0) this.lost++;
    this.resetChain();
  }

  resetChain() { this.pending = this.chainTime = this.idle = 0; }

  // A chain runs on over the line, and counts for the lap you bank it in. Only the end of the race banks it for you.
  finishLap(last = false) {
    if (last) this.bank();
    this.laps.push(this.score - this.lapBase);
    this.lapBase = this.score;
  }
}

// Targets are proportional to track length, so short circuits do not require the same score as long tracks.
export function driftTargets(length, laps = 3) {
  return [1.2, 2.8, 5].map((density) => Math.round(length * laps * density / 100) * 100);
}
export function driftMedal(score, targets) {
  return score >= targets[2] ? 'Gold' : score >= targets[1] ? 'Silver' : score >= targets[0] ? 'Bronze' : 'No medal yet';
}
