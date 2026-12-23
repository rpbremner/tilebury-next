import { parentPort } from 'node:worker_threads';
import { playGame, type GameOptions } from './game.ts';
import type { Job } from './pool.ts';
import { taxTrial, trials, type TrialOptions } from './trials.ts';

function run({ kind, args }: Job): unknown {
  switch (kind) {
    case 'game': return playGame(args as GameOptions);
    case 'trial': return trials(args as TrialOptions);
    case 'taxes': return taxTrial(args as TrialOptions);
  }
}

parentPort!.on('message', (job: Job & { id: number }) => {
  parentPort!.postMessage({ id: job.id, result: run(job) });
});
