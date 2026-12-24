'use strict';
/* Sechs Landschaften. Jede legt Himmel, Licht, Schichten, Boden, Pflanzen und Wetter fest.
   amb/ambK: Farbe der Umgebung, die Türme und Dinge leicht einfärbt · sun: x 0..1, y 0..1 im Bild */

const BIOMES = {
  wiese: {
    n: 'Morgenwiese', sky: ['#3f8fc4', '#86c9d8', '#cfe9d3', '#fdf1c4'], sun: [0.2, 0.42], sunC: '#fff6d0', sunR: 46, glow: '#ffe9a8',
    clouds: ['#ffffff', '#cfe3ea'], ridge: ['#a9d2d2', '#7fbcb4', '#549b86', '#357a5f'], haze: '#dff0d8',
    turf: '#6dbb3a', turfHi: '#a5dc4f', turfLo: '#3f8a35', soil: ['#8a5a36', '#6f4429', '#573423', '#43291f'], stone: '#b7a58c',
    water: ['#2f9fb0', '#14586f'], foam: '#e9fbf4', amb: '#ffe9b0', ambK: 0.08, trees: ['laub', 'laub', 'birke', 'busch'], leaf: ['#4d9e3c', '#6cb743', '#8ccb4d'],
    flora: ['#ffffff', '#ffd84d', '#f2708f'], weather: 'pollen', night: 0, mill: true, birds: true, song: 0,
  },
  abend: {
    n: 'Abendglut', sky: ['#43306b', '#a8456f', '#f0774f', '#ffce73'], sun: [0.72, 0.62], sunC: '#fff0b8', sunR: 78, glow: '#ffb45a',
    clouds: ['#ffb98a', '#b4567a'], ridge: ['#c9606a', '#97456b', '#683563', '#452752'], haze: '#ffb070',
    turf: '#c98a2b', turfHi: '#f6c14c', turfLo: '#8a4f28', soil: ['#7b3f35', '#612f34', '#4a2432', '#361b2b'], stone: '#c98f74',
    water: ['#e2705a', '#5c2a5b'], foam: '#ffe0b0', amb: '#ff8a4a', ambK: 0.17, trees: ['laub', 'laub', 'birke', 'busch'], leaf: ['#d9502e', '#ef8a2c', '#f6b93b'],
    flora: ['#ffe9a8', '#ff8f5a', '#d94f70'], weather: 'laub', night: 0, mill: true, birds: true, song: 1,
  },
  nacht: {
    n: 'Mondnacht', sky: ['#0b1838', '#173462', '#2c5f86', '#5fa0a0'], sun: [0.76, 0.27], sunC: '#fbf6da', sunR: 62, glow: '#bfe6e6', moon: true,
    clouds: ['#4f7d9c', '#1f4468'], ridge: ['#3b7288', '#28566f', '#1b3f58', '#122c43'], haze: '#5fa0a0',
    turf: '#2e7d6b', turfHi: '#6fc7a0', turfLo: '#1b5152', soil: ['#3f3a58', '#322d4a', '#27233d', '#1d1a30'], stone: '#8a8fae',
    water: ['#2b7a94', '#0d2a49'], foam: '#c8f3ea', amb: '#24407a', ambK: 0.33, trees: ['tanne', 'tanne', 'laub', 'busch'], leaf: ['#1c5a56', '#27736a', '#3c9280'],
    flora: ['#bff5e0', '#f7e08a', '#9db7ff'], weather: 'gluehwurm', night: 1, mill: true, birds: false, stars: true, song: 2,
  },
  frost: {
    n: 'Frostkamm', sky: ['#5a78b8', '#93b2dc', '#cddcf0', '#fbe3dc'], sun: [0.3, 0.55], sunC: '#fffaf0', sunR: 50, glow: '#ffdcc8',
    clouds: ['#ffffff', '#c3cfe8'], ridge: ['#c3d1ea', '#9fb3d8', '#7a92c0', '#5a72a4'], haze: '#eef1fa',
    turf: '#f4f8ff', turfHi: '#ffffff', turfLo: '#a9bfe2', soil: ['#6f7ba3', '#59648c', '#465075', '#363e5f'], stone: '#cfd8ee',
    water: ['#6fb0d8', '#2d5f97'], foam: '#ffffff', amb: '#b9cdf2', ambK: 0.13, trees: ['schneetanne', 'schneetanne', 'schneetanne', 'kahl'], leaf: ['#2f6a66', '#3f7f78', '#54958a'],
    flora: [], weather: 'schnee', night: 0, mill: true, birds: false, song: 0,
  },
  duene: {
    n: 'Dünenmeer', sky: ['#1d86a5', '#55b9bd', '#b7dcbc', '#fbe0a0'], sun: [0.58, 0.24], sunC: '#fffbe6', sunR: 44, glow: '#fff0b0',
    clouds: ['#fff6de', '#ead9b0'], ridge: ['#e7c58c', '#d99f68', '#c07a50', '#99583f'], haze: '#f8dfa8',
    turf: '#eec473', turfHi: '#ffe3a0', turfLo: '#c98c4c', soil: ['#d9964f', '#bf7440', '#a05a38', '#7d4230'], stone: '#f2d6a6',
    water: ['#22a5a0', '#0c5c6b'], foam: '#f3ffe9', amb: '#ffd98a', ambK: 0.1, trees: ['kaktus', 'palme', 'palme', 'kaktus'], leaf: ['#3c8f55', '#58a85a', '#7cbd5e'],
    flora: ['#f0567a', '#ffb52e'], weather: 'sand', night: 0, mill: false, mesa: true, birds: true, song: 1,
  },
  glut: {
    n: 'Aschental', sky: ['#1f1a2b', '#4b2438', '#96322f', '#f0702c'], sun: [0.5, 0.8], sunC: '#ffd27a', sunR: 0, glow: '#ff6a2a',
    clouds: ['#5a3a48', '#2b2030'], ridge: ['#7a3238', '#562735', '#3c1f2e', '#2a1826'], haze: '#d9552c',
    turf: '#5b5564', turfHi: '#8f8796', turfLo: '#37313f', soil: ['#453642', '#362a36', '#29202b', '#1e1822'], stone: '#8a7a86',
    water: ['#ffb02e', '#d63a12'], foam: '#fff2a0', lava: true, amb: '#5a2436', ambK: 0.24, trees: ['kahl', 'kahl', 'kahl', 'pilz'], leaf: ['#8c2f3a', '#b8443a', '#e0673a'],
    flora: ['#ff8a3a', '#ffcf5a'], weather: 'asche', night: 0.6, mill: false, volcano: true, birds: false, song: 2,
  },
};
