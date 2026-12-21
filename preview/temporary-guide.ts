import assert from 'node:assert/strict';

// Both local editions keep their city and song settings in the page, not the browser's save slot.
export function temporaryGuide(bundle: string): string {
  for (const [live, local] of [
    ['Autosave, new cities and screenshots.', 'Temporary towns, new cities and screenshots.'],
    ['Autosave', 'Temporary town'],
    ['Your city saves itself in this browser. Save now in the menu saves at once.', 'Reloading or choosing another start replaces this town.'],
    ['Kept for good', 'This session'],
    ['in this browser, even in a new city. Reloading never earns a song twice, and Sandbox',
      'until you reload or switch starts, even in a new city. Sandbox'],
  ]) {
    assert.ok(bundle.includes(live), `Check the playtest wording for: ${live}`);
    bundle = bundle.replace(live, local);
  }
  return bundle;
}
