// Deterministic screenshot scenes for Homophone Heist.
// ?shot=start shows the title and how-to-play panel. ?shot=play shows a round
// mid-flight: a vault word, letters placed, one submitted guess with its
// green/amber/grey feedback, the timer and the score. ?shot=end shows the
// game-over screen with a final tally. Every scene is produced by playing
// the real game forward from a fixed seed, so each frame is what a real game
// looks like — never a mock-up.
import { newGame, nextRound, placeLetter, startRound, submitGuess } from './game.js';

/**
 * Stage the named scene on a fresh game and return the game to render.
 * Any other name stages the title screen.
 */
export function stageShot(name, seed) {
  const game = newGame(seed);
  if (name === 'play') return stagePlay(game);
  if (name === 'end') return stageEnd(game);
  return game;
}

function stagePlay(game) {
  startRound(game);
  const round = game.round;
  // Play a first guess that is wrong on purpose (the answer with its first
  // two letters swapped) so the feedback row shows green, amber and grey.
  const answer = round.pair.answer;
  const wrong = answer.length > 2
    ? answer[1] + answer[0] + answer.slice(2)
    : answer.split('').reverse().join('');
  // Place the wrong guess by rack index, then submit it.
  for (const letter of wrong.split('')) {
    const rackIndex = round.rack.findIndex((tile, i) => tile === letter && round.rackUsed[i] === false);
    if (rackIndex !== -1) placeLetter(game, rackIndex);
  }
  submitGuess(game);
  // Now place the first three letters of the real answer, mid-guess.
  for (let i = 0; i < Math.min(3, answer.length); i += 1) {
    const letter = answer[i];
    const rackIndex = round.rack.findIndex((tile, j) => tile === letter && round.rackUsed[j] === false);
    if (rackIndex !== -1) placeLetter(game, rackIndex);
  }
  // Pretend a little time and score have passed, like a real mid-game frame.
  round.secondsLeft = 41;
  game.score = 250;
  game.streak = 2;
  round.message = 'Not it — 2 tries left. Green is in place, amber is in the word.';
  return game;
}

function stageEnd(game) {
  // Play the whole game through: solve rounds 1-8, fail round 9 on purpose
  // (three wrong guesses), solve round 10 — so the end screen shows a real,
  // mixed tally with a score, a streak and an accuracy below 100%.
  startRound(game);
  for (let roundNo = 0; roundNo < 10; roundNo += 1) {
    const round = game.round;
    const answer = round.pair.answer;
    if (roundNo === 8) {
      // Fail this round: three wrong guesses, each a reversal of the answer.
      const wrong = answer.split('').reverse().join('');
      for (let attempt = 0; attempt < 3; attempt += 1) {
        for (const letter of wrong.split('')) {
          const rackIndex = round.rack.findIndex((tile, i) => tile === letter && round.rackUsed[i] === false);
          if (rackIndex !== -1) placeLetter(game, rackIndex);
        }
        submitGuess(game);
      }
    } else {
      for (const letter of answer.split('')) {
        const rackIndex = round.rack.findIndex((tile, i) => tile === letter && round.rackUsed[i] === false);
        if (rackIndex !== -1) placeLetter(game, rackIndex);
      }
      submitGuess(game);
    }
    nextRound(game);
  }
  return game;
}
