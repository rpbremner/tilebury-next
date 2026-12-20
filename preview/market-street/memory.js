import { SaveSlot, SETTINGS_KEY } from '../../src/storage.ts';

const openings = JSON.parse(document.getElementById('openings').textContent);
export const opening = location.hash === '#neighborhood' ? openings.neighborhood : openings.street;
const settings = { fires: false, dayNight: false, music: false, sound: false, minimap: false };
const data = new Map([[SETTINGS_KEY, JSON.stringify(settings)]]);
const memory = {
  getItem: key => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
  removeItem: key => data.delete(key),
};
if (!new SaveSlot(memory).write(opening.save)) throw new Error('Could not start the neighborhood');

// Bind both forms before the game opens any slot. The browser's storage is never touched.
export { memory as localStorage, memory as 'window.localStorage' };
