// Homophone Heist: boot the game, wire input, and stage screenshot scenes.
// Open plain for a real game; add ?shot=start|play|end&seed=1 for the
// deterministic frames the screenshots are taken from.
import {
  backToTitle, clearSlots, newGame, nextRound, placeLetter, removeLetter,
  startRound, submitGuess, tick, useHint, SCREEN_PLAY,
} from './game.js';
import { render } from './ui.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');

const game = shot ? stageShot(shot, seed) : newGame(seed);
let timer = null;

function stopTimer() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function startTimer() {
  stopTimer();
  timer = setInterval(() => {
    if (game.screen !== SCREEN_PLAY || !game.round) return;
    if (tick(game)) {
      stopTimer();
      render(game, actions);
    } else {
      render(game, actions);
    }
  }, 1000);
}

const actions = {
  start() {
    startRound(game);
    startTimer();
    render(game, actions);
  },
  place(rackIndex) {
    if (placeLetter(game, rackIndex)) render(game, actions);
  },
  remove(slotIndex) {
    if (removeLetter(game, slotIndex)) render(game, actions);
  },
  clear() {
    clearSlots(game);
    render(game, actions);
  },
  hint() {
    if (useHint(game) !== null) render(game, actions);
  },
  submit() {
    const result = submitGuess(game);
    if (result === 'solved' || result === 'wrong') stopTimer();
    render(game, actions);
  },
  next() {
    if (nextRound(game)) startTimer();
    render(game, actions);
  },
  again() {
    backToTitle(game);
    render(game, actions);
  },
};

// Keyboard play: letters go to the next empty slot, Enter submits,
// Backspace pulls the last letter back, H asks for a hint.
document.addEventListener('keydown', (event) => {
  if (game.screen !== SCREEN_PLAY || !game.round) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toUpperCase();
  if (/^[A-Z]$/.test(key)) {
    const round = game.round;
    const rackIndex = round.rack.findIndex((letter, i) => letter === key && round.rackUsed[i] === false);
    if (rackIndex !== -1) actions.place(rackIndex);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (game.round.solved || game.round.failed) actions.next();
    else actions.submit();
  } else if (event.key === 'Backspace') {
    event.preventDefault();
    const round = game.round;
    for (let i = round.slots.length - 1; i >= 0; i -= 1) {
      if (round.slots[i] && !round.hints[i]) {
        actions.remove(i);
        break;
      }
    }
  } else if (key === 'H') {
    actions.hint();
  }
});

render(game, actions);
