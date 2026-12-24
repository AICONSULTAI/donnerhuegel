'use strict';
/* Alles, was man verschießen, anziehen oder einwerfen kann.
   g: 'schuss' (Geschoss) | 'gang' (Bewegung) | 'sofort' (antippen, wirkt gleich) | 'runde' (gilt eine Runde)
   price/pack: Preis für wie viele Stück · reload: Sekunden · r: Kraterradius · d: Schaden */

const ITEMS = {
  kugel:     { n: 'Eisenkugel',    g: 'schuss', price: 0,    pack: Infinity, reload: 2.1, r: 50,  d: 20, txt: 'Ehrliche Handarbeit. Geht nie aus.' },
  drilling:  { n: 'Drilling',      g: 'schuss', price: 250,  pack: 3, reload: 2.7, r: 42,  d: 13, txt: 'Drei Kugeln auf einmal, leicht gefächert.' },
  hopser:    { n: 'Hopser',        g: 'schuss', price: 250,  pack: 3, reload: 2.8, r: 46,  d: 15, txt: 'Springt viermal auf und knallt jedes Mal.' },
  fass:      { n: 'Rollfass',      g: 'schuss', price: 300,  pack: 3, reload: 2.8, r: 74,  d: 30, txt: 'Rollt den Hang hinab, bis es jemanden trifft.' },
  maulwurf:  { n: 'Maulwurf',      g: 'schuss', price: 300,  pack: 3, reload: 3.0, r: 108, d: 26, txt: 'Bohrt sich ein und sprengt den Boden unter den Füßen weg.' },
  brummer:   { n: 'Brummer',       g: 'schuss', price: 350,  pack: 3, reload: 3.2, r: 96,  d: 36, txt: 'Großer Krater, großer Ärger.' },
  frost:     { n: 'Eisblume',      g: 'schuss', price: 350,  pack: 2, reload: 3.0, r: 96,  d: 10, txt: 'Friert Türme vier Sekunden lang ein.' },
  feuer:     { n: 'Drachenöl',     g: 'schuss', price: 400,  pack: 2, reload: 3.4, r: 30,  d: 8,  txt: 'Brennendes Öl, das bergab läuft.' },
  regen:     { n: 'Kronenregen',   g: 'schuss', price: 450,  pack: 2, reload: 3.6, r: 46,  d: 14, txt: 'Zerplatzt am höchsten Punkt in sieben Bomben.' },
  beben:     { n: 'Paukenschlag',  g: 'schuss', price: 450,  pack: 2, reload: 3.4, r: 56,  d: 15, txt: 'Eine Bodenwelle schleudert alle in die Luft.' },
  lanze:     { n: 'Lichtlanze',    g: 'schuss', price: 500,  pack: 2, reload: 3.4, r: 13,  d: 32, txt: 'Schnurgerade, mitten durch den Berg.' },
  nase:      { n: 'Spürnase',      g: 'schuss', price: 550,  pack: 2, reload: 3.4, r: 60,  d: 25, txt: 'Rakete, die sich den nächsten Gegner sucht.' },
  luftpost:  { n: 'Luftpost',      g: 'schuss', price: 700,  pack: 1, reload: 4.0, r: 56,  d: 20, txt: 'Leuchtsignal. Der Doppeldecker wirft sieben Pakete ab.' },
  strudel:   { n: 'Strudel',       g: 'schuss', price: 800,  pack: 1, reload: 4.2, r: 130, d: 30, txt: 'Verschluckt Erde, Kugeln und Türme.' },
  sonne:     { n: 'Sonnensturz',   g: 'schuss', price: 1200, pack: 1, reload: 5.0, r: 235, d: 80, txt: 'Danach ist da kein Hügel mehr.' },

  beine:     { n: 'Wanderbeine',   g: 'gang',   price: 450,  pack: 1, runde: true, txt: 'Dein Turm läuft! Eine Runde lang, solange Dampf im Kessel ist.' },
  feder:     { n: 'Sprungfeder',   g: 'gang',   price: 250,  pack: 2, reload: 2.4, r: 0, d: 20, txt: 'Du bist die Kugel: hüpf, wohin du zielst, und plätte, wer dort steht.' },
  portal:    { n: 'Portalkugel',   g: 'gang',   price: 300,  pack: 2, reload: 2.4, r: 0, d: 0,  txt: 'Wo sie landet, stehst du.' },
  wall:      { n: 'Erdwall',       g: 'gang',   price: 150,  pack: 3, reload: 2.0, r: 0, d: 0,  txt: 'Schüttet einen Hügel auf. Als Deckung oder als Gemeinheit.' },

  kuppel:    { n: 'Schutzkuppel',  g: 'sofort', price: 300,  pack: 2, txt: 'Fängt neun Sekunden lang bis zu 60 Schaden ab.' },
  flicken:   { n: 'Flickzeug',     g: 'sofort', price: 250,  pack: 2, txt: 'Mauert sofort 40 Lebenspunkte wieder an.' },

  rohr:      { n: 'Fernrohr',      g: 'runde',  price: 200,  pack: 1, runde: true, txt: 'Zeigt die ganze Flugbahn samt Wind.' },
  schirm:    { n: 'Fallschirm',    g: 'runde',  price: 150,  pack: 1, runde: true, txt: 'Kein Fallschaden, egal wer dir den Boden klaut.' },
  mauer:     { n: 'Dicke Mauern',  g: 'runde',  price: 400,  pack: 1, runde: true, txt: '50 Lebenspunkte extra.' },
  lader:     { n: 'Schnelllader',  g: 'runde',  price: 450,  pack: 1, runde: true, txt: 'Ein Drittel weniger Ladezeit.' },
};
const ITEM_IDS = Object.keys(ITEMS);
for (const id of ITEM_IDS) ITEMS[id].id = id;
const FIREABLE = ITEM_IDS.filter(id => ITEMS[id].reload);
const SHOP_GROUPS = [
  ['gang', 'Bewegung', 'Stellung wechseln statt einstecken'],
  ['schuss', 'Geschosse', 'Was es krachen lässt'],
  ['sofort', 'Notfall', 'Im Gefecht antippen, wirkt sofort'],
  ['runde', 'Ausbau', 'Gilt für die nächste Runde'],
];

/* Alles, was als Objekt durch die Luft fliegt oder am Boden liegt */
const KINDS = ['kugel', 'drilling', 'hopser', 'fass', 'maulwurf', 'brummer', 'frost', 'feuer', 'regen', 'tropfen',
  'beben', 'nase', 'luftpost', 'paket', 'strudel', 'sonne', 'portal', 'wall', 'flamme'];

const EMOTES = ['Daneben!', 'Autsch!', 'Na warte …', 'Hihi!', 'Sitzt!', 'Prost!'];

const BOT_NAMES = ['Graf Zack', 'Tante Trutz', 'Knurrfried', 'Oma Kanone', 'Baron Bumm', 'Schiefer Franz', 'Frau Donner', 'Bammelburg'];
const LEVELS = [
  { n: 'Lehrling', err: 12,  perr: 14,  learn: 0.87, react: 2.2, dodge: 0.10 },
  { n: 'Geselle',  err: 7,   perr: 9,   learn: 0.78, react: 1.3, dodge: 0.45 },
  { n: 'Meister',  err: 3.2, perr: 4,   learn: 0.68, react: 0.7, dodge: 0.85 },
];

const COLORS = [
  { n: 'Rot',     c: '#e2412f' }, { n: 'Blau',    c: '#2b7bd6' }, { n: 'Gelb', c: '#f4b41f' },
  { n: 'Grün',    c: '#43a047' }, { n: 'Violett', c: '#8e55cf' }, { n: 'Türkis', c: '#19b0a2' },
  { n: 'Rosa',    c: '#f0709f' }, { n: 'Rauch',   c: '#4a5068' },
];
const DESIGNS = ['Bergfried', 'Hexenturm', 'Zwiebelturm', 'Leuchtturm', 'Sternwarte', 'Wasserturm'];
