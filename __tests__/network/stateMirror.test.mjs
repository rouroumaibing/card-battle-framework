import { mirrorWinner, mirrorState, rehydrateRng } from '../../framework/network/stateMirror.mjs';

describe('stateMirror', () => {
  describe('mirrorWinner', () => {
    it('returns null for null', () => {
      expect(mirrorWinner(null, 0)).toBeNull();
    });
    it('returns draw for draw', () => {
      expect(mirrorWinner('draw', 0)).toBe('draw');
    });
    it('converts absolute seat to relative (myIndex=0)', () => {
      expect(mirrorWinner(0, 0)).toBe(0);
      expect(mirrorWinner(1, 0)).toBe(1);
    });
    it('converts absolute seat to relative (myIndex=1)', () => {
      expect(mirrorWinner(1, 1)).toBe(0);
      expect(mirrorWinner(0, 1)).toBe(1);
    });
  });

  describe('mirrorState', () => {
    it('returns null for null', () => {
      expect(mirrorState(null, 0)).toBeNull();
    });
    it('reorders players for myIndex=1', () => {
      const state = {
        players: [{ name: 'A' }, { name: 'B' }],
        currentPlayer: 1,
        winner: null,
      };
      const mirrored = mirrorState(state, 1);
      expect(mirrored.players[0]).toEqual({ name: 'B' });
      expect(mirrored.players[1]).toEqual({ name: 'A' });
      expect(mirrored.currentPlayer).toBe(0);
    });
    it('keeps players for myIndex=0', () => {
      const state = {
        players: [{ name: 'A' }, { name: 'B' }],
        currentPlayer: 0,
        winner: null,
      };
      const mirrored = mirrorState(state, 0);
      expect(mirrored.players[0]).toEqual({ name: 'A' });
      expect(mirrored.currentPlayer).toBe(0);
    });
  });

  describe('rehydrateRng', () => {
    it('rebuilds SeededRNG from seed+state', () => {
      const plain = { rng: { seed: 42, state: 99 }, foo: 'bar' };
      const result = rehydrateRng(plain);
      expect(result.rng.seed).toBe(42);
      expect(result.rng.state).toBe(99);
      expect(result.foo).toBe('bar');
      expect(typeof result.rng.next).toBe('function');
    });
    it('returns null for null', () => {
      expect(rehydrateRng(null)).toBeNull();
    });
  });
});
