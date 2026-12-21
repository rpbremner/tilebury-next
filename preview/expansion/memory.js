import { SaveSlot, SETTINGS_KEY } from '../../src/storage.ts';

export const openings = JSON.parse(document.getElementById('openings').textContent);
export const first = openings.find(item => `#${item.id}` === location.hash) ?? openings[0];
const data = new Map([[SETTINGS_KEY, JSON.stringify({ fires: false })]]);
const memory = {
  getItem: key => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
  removeItem: key => data.delete(key),
};
if (!new SaveSlot(memory).write(first.save)) throw new Error('Could not start the town');

// esbuild binds both forms used by the shell, including settings and page exit.
export { memory as localStorage, memory as 'window.localStorage' };
