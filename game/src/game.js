// Homophone Heist: game state, rules and scoring.
// A game is 10 rounds. Each round shows a VAULT word and its meaning; the
// player builds the word that sounds the same but is spelled differently.
// Three tries per round, 60 seconds on the clock, hints cost points, and a
// win streak multiplies the points. No network, no randomness outside the seed.
import { buildRack, pickRounds } from './words.js';

export const ROUNDS_PER_GAME = 10;
export const TRIES_PER_ROUND = 3;
export const ROUND_SECONDS = 60;
export const HINT_COST = 25;
export const WRONG_GUESS_COST = 10;
export const BASE_POINTS = 100;
export const TRY_BONUS = 50;
export const TIME_BONUS_MAX = 50;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/** Feedback for one guessed letter: right spot, in the word, or not in it. */
export const MARK_RIGHT = 'right';
export const MARK_ELSEWHERE = 'elsewhere';
export const MARK_ABSENT = 'absent';

/**
 * Wordle-style marking that handles repeated letters fairly: first pass marks
 * exact matches, second pass marks misplaced letters only while the answer
 * still has an unclaimed copy of that letter.
 */
export function markGuess(guess, answer) {
  const marks = new Array(guess.length).fill(MARK_ABSENT);
  const remaining = {};
  for (let i = 0; i < answer.length; i += 1) {
    if (guess[i] === answer[i]) marks[i] = MARK_RIGHT;
    else remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i += 1) {
    if (marks[i] !== MARK_RIGHT && remaining[guess[i]] > 0) {
      marks[i] = MARK_ELSEWHERE;
      remaining[guess[i]] -= 1;
    }
  }
  return marks;
}

/** Streak multiplier: +10% per win in a row, capped at double points. */
export function streakMultiplier(streak) {
  return Math.min(2, 1 + 0.1 * streak);
}

export function newGame(seed) {
  const rounds = pickRounds(seed, ROUNDS_PER_GAME);
  return {
    seed,
    screen: SCREEN_TITLE,
    roundIndex: 0,
    rounds,
    score: 0,
    solved: 0,
    bestStreak: 0,
    streak: 0,
    guessesMade: 0,
    guessesRight: 0,
    round: null,
    over: null,
  };
}

/** Start (or restart) the round at `game.roundIndex`, dealing its rack. */
export function startRound(game) {
  const pair = game.rounds[game.roundIndex];
  const rackSeed = game.seed * 1000 + game.roundIndex + 7;
  game.round = {
    pair,
    rack: buildRack(pair.answer, rackSeed),
    rackUsed: new Array(pair.answer.length + 3).fill(false),
    slots: new Array(pair.answer.length).fill(''),
    hints: new Array(pair.answer.length).fill(false),
    triesLeft: TRIES_PER_ROUND,
    secondsLeft: ROUND_SECONDS,
    guesses: [],
    hintCount: 0,
    solved: false,
    failed: false,
    message: '',
    pointsWon: 0,
  };
  game.screen = SCREEN_PLAY;
  return game.round;
}

/** Place the rack letter at `rackIndex` into the first empty slot. */
export function placeLetter(game, rackIndex) {
  const round = game.round;
  if (!round || round.solved || round.failed) return false;
  if (round.rackUsed[rackIndex]) return false;
  const slot = round.slots.indexOf('');
  if (slot === -1) return false;
  round.slots[slot] = round.rack[rackIndex];
  round.rackUsed[rackIndex] = slot;
  return true;
}

/** Take the letter back out of slot `slotIndex`, freeing its rack tile. */
export function removeLetter(game, slotIndex) {
  const round = game.round;
  if (!round || round.solved || round.failed) return false;
  if (round.hints[slotIndex]) return false; // a hinted letter is locked in
  const letter = round.slots[slotIndex];
  if (!letter) return false;
  const rackIndex = round.rackUsed.indexOf(slotIndex);
  if (rackIndex !== -1) round.rackUsed[rackIndex] = false;
  round.slots[slotIndex] = '';
  return true;
}

/** Clear every placed letter back to the rack. */
export function clearSlots(game) {
  const round = game.round;
  if (!round) return;
  round.slots.fill('');
  round.rackUsed.fill(false);
}

/** Reveal one unrevealed slot letter for HINT_COST points. */
export function useHint(game) {
  const round = game.round;
  if (!round || round.solved || round.failed) return null;
  if (round.hintCount >= 2) return null;
  const hidden = [];
  for (let i = 0; i < round.slots.length; i += 1) {
    if (!round.hints[i] && round.slots[i] !== round.pair.answer[i]) hidden.push(i);
  }
  if (hidden.length === 0) return null;
  const slot = hidden[Math.floor(hidden.length / 2)];
  // Free the rack tile that was sitting in the hinted slot, if any.
  if (round.slots[slot]) removeLetter(game, slot);
  round.slots[slot] = round.pair.answer[slot];
  round.hints[slot] = true;
  round.hintCount += 1;
  game.score = Math.max(0, game.score - HINT_COST);
  return slot;
}

/**
 * Submit the letters currently in the slots. Returns 'solved', 'wrong',
 * 'incomplete' or 'done'. A solved round scores base points plus a bonus for
 * tries and time left, multiplied by the win streak.
 */
export function submitGuess(game) {
  const round = game.round;
  if (!round || round.solved || round.failed) return 'done';
  if (round.slots.includes('')) {
    round.message = 'Fill every slot first — tap the rack or type the letters.';
    return 'incomplete';
  }
  const guess = round.slots.join('');
  const answer = round.pair.answer;
  game.guessesMade += 1;
  if (guess === answer) {
    const timeBonus = Math.round((TIME_BONUS_MAX * round.secondsLeft) / ROUND_SECONDS);
    const raw = BASE_POINTS + TRY_BONUS * round.triesLeft + timeBonus;
    const points = Math.round(raw * streakMultiplier(game.streak));
    game.score += points;
    game.streak += 1;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.solved += 1;
    game.guessesRight += 1;
    round.solved = true;
    round.pointsWon = points;
    round.guesses.push({ word: guess, marks: markGuess(guess, answer) });
    round.message = `Cracked it! ${answer} — ${round.pair.answerClue}. +${points} points.`;
    return 'solved';
  }
  round.triesLeft -= 1;
  game.score = Math.max(0, game.score - WRONG_GUESS_COST);
  round.guesses.push({ word: guess, marks: markGuess(guess, answer) });
  if (round.triesLeft <= 0) {
    round.failed = true;
    game.streak = 0;
    round.message = `Out of tries — the word was ${answer} (${round.pair.answerClue}).`;
    return 'wrong';
  }
  round.message = `Not it — ${round.triesLeft} ${round.triesLeft === 1 ? 'try' : 'tries'} left. Green is in place, amber is in the word.`;
  clearSlots(game);
  return 'wrong';
}

/** One second of the round clock. Returns true when time runs out. */
export function tick(game) {
  const round = game.round;
  if (!round || round.solved || round.failed) return false;
  round.secondsLeft -= 1;
  if (round.secondsLeft <= 0) {
    round.secondsLeft = 0;
    round.failed = true;
    game.streak = 0;
    round.message = `Time's up — the word was ${round.pair.answer} (${round.pair.answerClue}).`;
    return true;
  }
  return false;
}

/** Move on after a round ends. Returns false when the game is over. */
export function nextRound(game) {
  if (game.roundIndex + 1 >= ROUNDS_PER_GAME) {
    game.screen = SCREEN_OVER;
    game.over = {
      score: game.score,
      solved: game.solved,
      bestStreak: game.bestStreak,
      accuracy: game.guessesMade === 0 ? 0 : Math.round((100 * game.guessesRight) / game.guessesMade),
    };
    return false;
  }
  game.roundIndex += 1;
  startRound(game);
  return true;
}

/** Back to the title screen, keeping the same seed so a replay deals anew. */
export function backToTitle(game) {
  const fresh = newGame(game.seed + 1);
  Object.assign(game, fresh);
  return game;
}
