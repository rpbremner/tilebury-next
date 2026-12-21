import type { TownFigures } from '../../../src/core/economy.ts';

// Mill Road after 60 residents move in. Food counts people fed per month, not plots
// or housing capacity. A shows the gap before imports (60 of 320), not zero after.
// These sample figures illustrate the interface, not a yield or bar-scaling rule.
export const foodBalance = {
  pop: 320,
  food: { local: 260, imports: 60, surplus: 0 },
  demand: { a: 0.1875 },
} as const satisfies Pick<TownFigures, 'pop'> & {
  food: { local: number; imports: number; surplus: number };
  demand: { a: number };
};
