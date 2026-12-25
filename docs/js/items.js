'use strict';
/* Alles, was man verschießen, anziehen oder einwerfen kann.
   g: 'schuss' (Geschoss) | 'gang' (Bewegung) | 'sofort' (antippen, wirkt gleich) | 'runde' (gilt eine Runde)
   price/pack: Preis für wie viele Stück · reload: Sekunden · r: Kraterradius · d: Schaden
   hp: Leben, als Punkte (Kuppel) oder als Anteil am vollen Leben (Flickzeug, Mauern) */

/* Wie viel ein Turm aushält. Eine Eisenkugel nimmt 20. Danach richten sich auch Flut, Ertrinken und Taler je Treffer. */
const LEBEN = [[150, 'Wenig'], [300, 'Normal'], [500, 'Viel']], LEBEN0 = 300;

const ITEMS = {
  kugel:     { n: 'Eisenkugel',    g: 'schuss', price: 0,    pack: Infinity, reload: 2.0, r: 50,  d: 20, txt: 'Ehrliche Handarbeit. Geht nie aus.' },
  drilling:  { n: 'Drilling',      g: 'schuss', price: 250,  pack: 5, reload: 2.5, r: 42,  d: 13, txt: 'Drei Kugeln auf einmal, leicht gefächert.' },
  hopser:    { n: 'Hopser',        g: 'schuss', price: 250,  pack: 5, reload: 2.6, r: 46,  d: 15, txt: 'Springt viermal auf und knallt jedes Mal.' },
  fass:      { n: 'Rollfass',      g: 'schuss', price: 300,  pack: 5, reload: 2.6, r: 74,  d: 30, txt: 'Rollt den Hang hinab, bis es jemanden trifft.' },
  maulwurf:  { n: 'Maulwurf',      g: 'schuss', price: 300,  pack: 5, reload: 2.8, r: 108, d: 26, txt: 'Bohrt sich ein und sprengt den Boden unter den Füßen weg.' },
  brummer:   { n: 'Brummer',       g: 'schuss', price: 350,  pack: 5, reload: 3.0, r: 96,  d: 36, txt: 'Großer Krater, großer Ärger.' },
  frost:     { n: 'Eisblume',      g: 'schuss', price: 350,  pack: 3, reload: 2.9, r: 96,  d: 10, txt: 'Friert Türme vier Sekunden lang ein.' },
  disco:     { n: 'Discokugel',    g: 'schuss', price: 400,  pack: 3, reload: 3.0, r: 44,  d: 10, txt: 'Tanzzwang! Wer danebensteht, hüpft fünf Sekunden lang und zielt daneben.' },
  feuer:     { n: 'Drachenöl',     g: 'schuss', price: 400,  pack: 3, reload: 3.1, r: 30,  d: 8,  txt: 'Brennendes Öl, das bergab läuft.' },
  regen:     { n: 'Kronenregen',   g: 'schuss', price: 450,  pack: 3, reload: 3.4, r: 46,  d: 14, txt: 'Zerplatzt am höchsten Punkt in sieben Bomben.' },
  beben:     { n: 'Paukenschlag',  g: 'schuss', price: 450,  pack: 3, reload: 3.1, r: 56,  d: 15, txt: 'Eine Bodenwelle schleudert alle in die Luft.' },
  lanze:     { n: 'Lichtlanze',    g: 'schuss', price: 500,  pack: 3, reload: 3.1, r: 13,  d: 32, txt: 'Schnurgerade, mitten durch den Berg.' },
  nase:      { n: 'Spürnase',      g: 'schuss', price: 550,  pack: 3, reload: 3.1, r: 60,  d: 25, txt: 'Rakete, die sich den nächsten Gegner sucht.' },
  luftpost:  { n: 'Luftpost',      g: 'schuss', price: 700,  pack: 2, reload: 3.8, r: 56,  d: 20, txt: 'Leuchtsignal. Der Doppeldecker wirft sieben Pakete ab.' },
  strudel:   { n: 'Strudel',       g: 'schuss', price: 800,  pack: 2, reload: 3.9, r: 130, d: 30, txt: 'Verschluckt Erde, Kugeln und Türme.' },
  schaf:     { n: 'Schaf',         g: 'schuss', price: 350,  pack: 2, reload: 3.0, r: 118, d: 55, nur: 1, txt: 'Läuft los und hüpft über Hindernisse. Noch mal Feuer: Es knallt.' },
  dynamit:   { n: 'Dynamit',       g: 'schuss', price: 400,  pack: 2, reload: 3.0, r: 150, d: 70, nur: 1, txt: 'Fällt dir vor die Füße, vier Sekunden Lunte. Am besten vom Seil abwerfen.' },
  granate:   { n: 'Heilige Granate', g: 'schuss', price: 900, pack: 1, reload: 4.4, r: 205, d: 95, nur: 1, txt: 'Hüpft, bleibt liegen, singt. Dann lauf.' },
  banane:    { n: 'Super-Banane',  g: 'schuss', price: 1000, pack: 1, reload: 4.8, r: 80,  d: 36, nur: 1, txt: 'Noch mal Feuer: Sie platzt in sechs kleine. Und noch mal: Alle knallen.' },
  sonne:     { n: 'Sonnensturz',   g: 'schuss', price: 1200, pack: 1, reload: 4.8, r: 235, d: 110, txt: 'Danach ist da kein Hügel mehr.' },

  beine:     { n: 'Wanderbeine',   g: 'gang',   price: 450,  pack: 1, runde: true, txt: 'Dein Turm läuft! Gilt eine Runde, solange Dampf da ist.' },
  feder:     { n: 'Sprungfeder',   g: 'gang',   price: 250,  pack: 3, reload: 2.3, r: 0, d: 20, txt: 'Hüpf, wohin du zielst, und plätte, wer dort steht.' },
  portal:    { n: 'Portalkugel',   g: 'gang',   price: 300,  pack: 3, reload: 2.3, r: 0, d: 0,  txt: 'Wo sie landet, stehst du.' },
  wall:      { n: 'Erdwall',       g: 'gang',   price: 150,  pack: 5, reload: 1.9, r: 0, d: 0,  txt: 'Schüttet einen Hügel auf. Als Deckung oder als Gemeinheit.' },

  kuppel:    { n: 'Schutzkuppel',  g: 'sofort', price: 300,  pack: 3, hp: 120, txt: 'Fängt neun Sekunden lang bis zu 120 Schaden ab.' },
  flicken:   { n: 'Flickzeug',     g: 'sofort', price: 250,  pack: 3, hp: 0.35, txt: 'Mauert sofort ein gutes Drittel deines Lebens wieder an.' },

  rohr:      { n: 'Fernrohr',      g: 'runde',  price: 200,  pack: 1, runde: true, txt: 'Zeigt die ganze Flugbahn samt Wind.' },
  schirm:    { n: 'Fallschirm',    g: 'runde',  price: 150,  pack: 1, runde: true, txt: 'Kein Fallschaden, egal wer dir den Boden klaut.' },
  mauer:     { n: 'Dicke Mauern',  g: 'runde',  price: 400,  pack: 1, runde: true, hp: 0.4, txt: 'Fast die Hälfte mehr Leben.' },
  lader:     { n: 'Schnelllader',  g: 'runde',  price: 450,  pack: 1, runde: true, txt: 'Ein Drittel weniger Ladezeit.' },
};
const ITEM_IDS = Object.keys(ITEMS);
for (const id of ITEM_IDS) ITEMS[id].id = id;
const FIREABLE = ITEM_IDS.filter(id => ITEMS[id].reload);
/* nur: gibt es nur im Advanced Mode. Dort hat dafür jeder Turm Beine, die muss keiner kaufen. */
const imLaden = (id, gross) => ITEMS[id].price > 0 && (gross ? id !== 'beine' : !ITEMS[id].nur);
/* Wer raus ist, spukt weiter: kleine Bomben, und ab und zu dreht der Geist den Wind.
   wind/start: Sekunden, bis der Wind wieder bzw. zum ersten Mal gedreht werden kann */
const SPUK = { n: 'Geisterbombe', reload: 3.4, r: 30, d: 9, wind: 14, start: 5 };
/* Verrückte Runden: eine Sonderregel gilt für alle, bis die Runde vorbei ist */
const REGELN = {
  mond:    { n: 'Mondschwere',      txt: 'Alles fliegt doppelt so weit. Nimm weniger Kraft!' },
  meteor:  { n: 'Meteoritenregen',  txt: 'Kopf einziehen, es regnet Steine.' },
  nebel:   { n: 'Nebelsuppe',       txt: 'Du siehst nur dich selbst und alles, was leuchtet.' },
  orkan:   { n: 'Orkan',            txt: 'Der Wind bläst fast dreimal so stark und dreht dauernd.' },
  flummi:  { n: 'Flummi-Runde',     txt: 'Jede Kugel springt erst zweimal auf, dann knallt sie.' },
  huehner: { n: 'Hühnerhof',        txt: 'Überall Hühner. Jedes davon explodiert.' },
};
const WIRBEL = [[0, 'Brav'], [1, 'Ab und zu'], [2, 'Volle Kanne']];   // wie oft es verrückt wird: Sonderregeln, Hühner, UFO
/* Riesen stecken mehr ein und teilen mehr aus, Zwerge trifft man kaum. [Größe, Schaden an ihnen, Schaden durch sie, Tempo] */
const WUCHS = [[1, 1, 1, 1], [1.5, 0.6, 1.4, 1], [0.6, 1, 1, 1.6]], PILZ = { n: ['', 'Riesenpilz', 'Zwergenpilz'], dauer: 18 };
const HUHN = { n: 'Huhn', r: 42, d: 17 }, DISCO = { r: 165, dauer: 5 }, METEOR = { r: 46, d: 20 }, UFO = { lp: 40, taler: 500 };
/* Kopfgeld auf den Führenden, dazu gibt es einen Extrastern */
const KOPFGELD = 400;
/* Teams: 0 = keins. Wer in der Unterzahl ist, bekommt mehr Leben. mate: so viel Schaden kommt bei eigenen Leuten an */
const TEAMS = [null, { c: '#ffb02e', z: '☁' }, { c: '#46c4ff', z: '⚡' }], MATE = 0.25;
const TEAMART = [[0, 'Jeder gegen jeden'], [1, 'Zwei Teams'], [2, 'Alle gegen Computer']];
const teamName = (art, t) => (t ? (art === 3 ? ['', 'Helden', 'Schlafmützen'] : art === 2 ? ['', 'Mensch', 'Blech'] : ['', 'Donner', 'Blitz'])[t] : '');   // 3: im Abenteuer
const SHOP_GROUPS = [
  ['gang', 'Bewegung', 'Stellung wechseln statt einstecken'],
  ['schuss', 'Geschosse', 'Was es krachen lässt'],
  ['sofort', 'Notfall', 'Im Gefecht antippen, wirkt sofort'],
  ['runde', 'Ausbau', 'Gilt für die nächste Runde'],
];

/* Alles, was als Objekt durch die Luft fliegt oder am Boden liegt */
const KINDS = ['kugel', 'drilling', 'hopser', 'fass', 'maulwurf', 'brummer', 'frost', 'feuer', 'regen', 'tropfen',
  'beben', 'nase', 'luftpost', 'paket', 'strudel', 'sonne', 'portal', 'wall', 'flamme', 'spuk', 'disco', 'meteor', 'schaf', 'dynamit', 'granate', 'banane', 'banini'];

const EMOTES = ['Daneben!', 'Autsch!', 'Na warte …', 'Hihi!', 'Sitzt!', 'Prost!'];

const BOT_NAMES = ['Graf Zack', 'Tante Trutz', 'Knurrfried', 'Oma Kanone', 'Baron Bumm', 'Schiefer Franz', 'Frau Donner', 'Bammelburg'];
/* err/perr: Streuung von Winkel und Kraft · learn: wie schnell sie sich einschießen · ruhe: so viel Streuung bleibt immer
   react: Denkpause in Sekunden. Wer reload ändert, muss sie mitziehen, sonst wird nur der Mensch langsamer. */
const LEVELS = [
  { n: 'Lehrling', err: 12,  perr: 14,  learn: 0.87, ruhe: 0.5, react: 2.9, dodge: 0.10 },
  { n: 'Geselle',  err: 7,   perr: 9,   learn: 0.78, ruhe: 0.65, react: 2.3, dodge: 0.45 },
  { n: 'Meister',  err: 3.2, perr: 4,   learn: 0.68, ruhe: 0.6, react: 1.4, dodge: 0.85 },
];

const COLORS = [
  { n: 'Rot',     c: '#e2412f' }, { n: 'Blau',    c: '#2b7bd6' }, { n: 'Gelb', c: '#f4b41f' },
  { n: 'Grün',    c: '#43a047' }, { n: 'Violett', c: '#8e55cf' }, { n: 'Türkis', c: '#19b0a2' },
  { n: 'Rosa',    c: '#f0709f' }, { n: 'Rauch',   c: '#4a5068' },
];
const DESIGNS = ['Bergfried', 'Hexenturm', 'Zwiebelturm', 'Leuchtturm', 'Sternwarte', 'Wasserturm'];
