// framework/network/stateMirror.mjs
import { SeededRNG } from '../engine/dist/rng.mjs';

export function mirrorWinner(winner, myIndex) {
  if (winner === null) return null;
  if (winner === 'draw') return 'draw';
  return winner === myIndex ? 0 : 1;
}

export function mirrorState(state, myIndex) {
  if (!state) return state;
  return {
    ...state,
    players: [state.players[myIndex], state.players[1 - myIndex]],
    currentPlayer: state.currentPlayer === myIndex ? 0 : 1,
    winner: mirrorWinner(state.winner, myIndex),
  };
}

export function rehydrateRng(plainState) {
  if (!plainState || !plainState.rng) return plainState;
  const r = new SeededRNG(plainState.rng.seed);
  r.state = plainState.rng.state;
  return { ...plainState, rng: r };
}
