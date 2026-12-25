'use strict';
/* Tastenbelegung: Vorgaben, eigene Belegung (bleibt im Browser gespeichert) und wie die Tasten heißen.
   Gemerkt wird die Lage der Taste (KeyboardEvent.code), beschriftet wird sie passend zur Tastatur. */

const ACTS = [
  ['fire', 'Feuer'], ['fine', 'Fein zielen'], ['left', 'Rohr nach links'], ['right', 'Rohr nach rechts'], ['prev', 'Waffe zurück'], ['next', 'Waffe vor'],
  ['walkL', 'Nach links laufen'], ['walkR', 'Nach rechts laufen'], ['kuppel', 'Schutzkuppel'], ['flicken', 'Flickzeug'],
  ['seil', 'Ninja-Seil werfen, loslassen'], ['hoch', 'Springen, Seil kürzer'], ['runter', 'Seil länger'], ['karte', 'Ganze Welt zeigen'], ['nah', 'Näher heran'], ['weit', 'Weiter weg'],   // nur im Advanced Mode
];
const PLUS = /^de/i.test(navigator.language || 'de') ? ['BracketRight', 'Slash'] : ['Equal', 'Minus'];   // dort liegen + und -
const KEYS0 = {
  solo: { left: ['ArrowLeft'], right: ['ArrowRight'], fine: ['ShiftLeft', 'ShiftRight'], fire: ['Space', 'Enter'], prev: ['KeyQ', 'ArrowUp'], next: ['KeyE', 'ArrowDown'], walkL: ['KeyA'], walkR: ['KeyD'], kuppel: ['KeyF'], flicken: ['KeyR'], seil: ['KeyC'], hoch: ['KeyW'], runter: ['KeyS'], karte: ['KeyM'], nah: ['NumpadAdd', PLUS[0]], weit: ['NumpadSubtract', PLUS[1]] },
  duoA: { left: ['KeyA'], right: ['KeyD'], fine: ['ShiftLeft'], fire: ['Space'], prev: ['KeyQ', 'KeyW'], next: ['KeyE', 'KeyS'], walkL: ['KeyZ'], walkR: ['KeyX'], kuppel: ['KeyC'], flicken: ['KeyV'] },
  duoB: { left: ['ArrowLeft'], right: ['ArrowRight'], fine: ['ShiftRight'], fire: ['Enter', 'NumpadEnter'], prev: ['KeyO', 'ArrowUp'], next: ['KeyP', 'ArrowDown'], walkL: ['Comma'], walkR: ['Period'], kuppel: ['KeyK'], flicken: ['KeyL'] },
};

const Keys = {
  map: {}, layout: null,
  load() {
    const own = Store.get('tasten', {}) || {}; this.map = {};
    for (const [p, acts] of Object.entries(KEYS0)) { this.map[p] = {}; const alle = Object.values(own[p] || {}).flat(); for (const [a, d] of Object.entries(acts)) { const o = own[p]?.[a]; this.map[p][a] = Array.isArray(o) ? o.filter(c => typeof c === 'string').slice(0, 2) : d.filter(c => !alle.includes(c)); } }   // neue Aktionen nehmen einer eigenen Belegung nichts weg
    navigator.keyboard?.getLayoutMap?.().then(m => { this.layout = m; this.onChange?.(); }).catch(() => {});   // nur manche Browser verraten die Beschriftung
  },
  save() { Store.set('tasten', this.map); this.onChange?.(); },
  reset(p) { for (const q of p === 'solo' ? ['solo'] : ['duoA', 'duoB']) this.map[q] = structuredClone(KEYS0[q]); this.save(); },
  /* Profile, die sich eine Tastatur teilen */
  group(p) { return p === 'solo' ? ['solo'] : ['duoA', 'duoB']; },
  /* Taste vergeben. War sie schon woanders, bekommt jene Aktion im Tausch die bisherige. Liefert den Namen der anderen Aktion. */
  set(p, act, slot, code) {
    const list = this.map[p][act], old = list[slot]; let other = '';
    if (code === old) return '';
    for (const q of this.group(p)) for (const [a, l] of Object.entries(this.map[q])) { const i = l.indexOf(code); if (i < 0) continue; if (q === p && a === act) { if (!old) return ''; l[i] = old; continue; } if (old) l[i] = old; else l.splice(i, 1); other = ACTS.find(x => x[0] === a)[1]; }
    if (slot < list.length) list[slot] = code; else list.push(code);
    this.save(); return other;
  },
  drop(p, act, slot) { this.map[p][act].splice(slot, 1); this.save(); },
  name(code) {
    if (!code) return ''; const n = KEY_NAMES[code]; if (n) return n; const l = this.layout?.get(code); if (l) return l.length === 1 ? l.toUpperCase() : l;
    const de = /^de/i.test(navigator.language || 'de'); if (de && DE_KEYS[code]) return DE_KEYS[code];
    return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
  },
  /* Beschriftung einer Aktion, z. B. „Leertaste“ */
  of(p, act, all) { const l = this.map[p][act].map(c => this.name(c)); return all ? [...new Set(l)] : l[0] || '–'; },
};
const KEY_NAMES = { Space: 'Leertaste', Enter: 'Enter', NumpadEnter: 'Num Enter', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Umschalt', ShiftRight: 'Umschalt r.', Tab: 'Tab', CapsLock: 'Feststell', Backspace: 'Rück', Delete: 'Entf', Insert: 'Einfg', Home: 'Pos1', End: 'Ende', PageUp: 'Bild ↑', PageDown: 'Bild ↓', Comma: 'Komma', Period: 'Punkt' };
const DE_KEYS = { KeyZ: 'Y', KeyY: 'Z', Semicolon: 'Ö', Quote: 'Ä', BracketLeft: 'Ü', BracketRight: '+', Minus: 'ß', Equal: '´', Slash: '-', Backquote: '^', Backslash: '#', IntlBackslash: '<' };
Keys.load();
