import { BUILDINGS, type Tool } from '../core/config.js';

export function toolName(t: Tool) { return t.name || BUILDINGS[t.building!].name; }

export function escapeHtml(s: unknown) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
