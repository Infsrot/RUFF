// RUFF Manufacturing music: original songs on rotation, all generated live (Web Audio, no files).
// Glassy lobby songs (soft piano, glass mallets, electric piano, bells, warm pads, round bass, water drops
// and bubbles) take turns with fast ones (square-wave leads, wobble and 808 bass, heavy drums).
// While a fault has the line down, a dark track takes over, and the song you were on comes back once it's cleared.
// Round 9: music starts at half volume on the first tap, click or key anywhere (browsers block sound before one).
// The button only mutes and unmutes; the song keeps going underneath. Mute and volume are remembered.
(function () {
  'use strict';
  const DOG = window.DOG = window.DOG || {};
  const KEY = 'dog.music';
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const GAP = 1.0; // a breath between songs, in seconds

  // melody rhythms, one bar of eighth notes each
  const RHY = {
    mid: [[1, 0, 0, 1, 0, 1, 0, 0], [0, 0, 1, 0, 1, 0, 1, 0], [1, 0, 1, 0, 0, 0, 0, 0], [0, 1, 0, 1, 1, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1], [1, 0, 0, 0, 0, 1, 1, 0]],
    slow: [[1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 1, 0]],
    busy: [[1, 0, 1, 0, 1, 0, 0, 1], [0, 1, 1, 0, 1, 0, 1, 0], [1, 0, 0, 1, 0, 1, 1, 0], [1, 1, 0, 1, 0, 0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [1, 0, 1, 1, 0, 1, 0, 0]],
    still: [[1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 0]],
    hook: [[1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 0, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1, 0, 1], [1, 1, 0, 0, 1, 0, 1, 1], [1, 0, 0, 1, 1, 0, 1, 0], [0, 1, 1, 0, 1, 1, 0, 0]]
  };
  // 16th-note patterns for the fast songs: arp orders over the 4 chord notes, and a trance gate
  const ARP16 = [[0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2], [0, 2, 1, 3, 0, 2, 1, 3, 1, 3, 2, 0, 1, 3, 2, 3], [3, 2, 1, 0, 1, 2, 3, 2, 3, 1, 2, 0, 2, 1, 3, 1]];
  const GATE = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1];
  // wobble bass bars: [start eighth, length in eighths, filter wobbles per beat, wobble shape, semitones up]
  const WOB = [
    [[0, 3, 2, 'sine', 0], [3, 1, 4, 'square', 0], [4, 4, 1.5, 'sine', 0]],
    [[0, 2, 4, 'sine', 0], [2, 2, 2, 'sawtooth', 0], [4, 2, 3, 'sine', 12], [6, 2, 6, 'square', 0]],
    [[0, 4, 1, 'sine', 0], [4, 2, 4, 'square', 0], [6, 1, 8, 'sine', 7], [7, 1, 8, 'sine', 12]],
    [[0, 3, 3, 'sawtooth', 0], [3, 3, 2, 'sine', 0], [6, 2, 8, 'square', -2]]
  ];

  // Each song: tempo, chords (bass note + left-hand voicing, s = melody notes allowed over a borrowed chord),
  // sections, and a form. Form rows are [section, tune (0 none, 1 verse, 2 bridge), comp style, bells, drums (0-2), comp sound].
  const SONGS = [
    {
      // round 4, after C418: a felt piano left alone in the lobby, lots of room between the notes, tape warmth
      name: 'Glass Lobby', bpm: 72, lv: 1.7, laps: 1, swing: 0.03, echo: 0.75, lead: 'felt', comp: 'felt', bass: 'felt', rhy: 'still', drops: 0.2, bubbles: 0.08, pad: 0.45, tape: 1,
      scale: [65, 67, 69, 72, 74, 76, 77, 79, 81, 84], end: [69, 72, 77, 81],
      ch: {
        F9: { b: 41, v: [57, 60, 64, 67] }, CE: { b: 40, v: [55, 60, 62, 67] }, Dm11: { b: 38, v: [53, 57, 60, 67] },
        Bb11: { b: 46, v: [57, 62, 64, 65] }, Am7: { b: 45, v: [55, 60, 64, 67] }, Gm9: { b: 43, v: [58, 62, 65, 69] }, Csus: { b: 48, v: [55, 60, 65, 67] }
      },
      sec: {
        intro: ['F9', 'F9', 'Bb11', 'Bb11'],
        a: ['F9', 'F9', 'CE', 'CE', 'Dm11', 'Dm11', 'Bb11', 'Csus'],
        b: ['Bb11', 'Bb11', 'Am7', 'Am7', 'Gm9', 'Gm9', 'Csus', 'Csus'],
        out: ['Bb11', 'Csus', 'F9', 'F9']
      },
      form: [['intro', 0, 'felt'], ['a', 1, 'felt'], ['a', 1, 'felt', 1], ['b', 2, 'drift', 1], ['a', 1, 'felt'], ['out', 0, 'drift', 1]]
    },
    {
      // round 4, trip-hop after Portishead: a dusty swung break, vinyl crackle, electric piano and a lonely theremin
      name: 'Atrium Rain', bpm: 84, lv: 0.55, laps: 1, swing: 0.12, echo: 0.75, lead: 'theremin', comp: 'ep', bass: 'sub', rhy: 'slow', drops: 0.25, bubbles: 0.05, drums: 'break', pad: 0.55, crackle: 1,
      scale: [67, 69, 70, 72, 74, 75, 77, 79, 81, 82], end: [67, 70, 74, 79],
      ch: {
        Gm9: { b: 43, v: [58, 62, 65, 69] }, Eb7: { b: 39, v: [55, 58, 62, 67] }, Cm9: { b: 36, v: [55, 58, 62, 63] },
        D7b9: { b: 38, v: [54, 57, 60, 63], s: [2, 6, 9, 0, 3, 7] }, Bb7: { b: 46, v: [57, 62, 65, 69] }, Am7b5: { b: 45, v: [55, 60, 63, 67] }
      },
      sec: {
        intro: ['Gm9', 'Gm9', 'Eb7', 'D7b9'],
        a: ['Gm9', 'Gm9', 'Eb7', 'Eb7', 'Cm9', 'Cm9', 'D7b9', 'D7b9'],
        b: ['Eb7', 'Bb7', 'Cm9', 'Gm9', 'Am7b5', 'Eb7', 'D7b9', 'D7b9'],
        out: ['Gm9', 'Eb7', 'Gm9', 'Gm9']
      },
      form: [['intro', 0, 'sparse', 0, 1], ['a', 1, 'stab', 0, 2], ['a', 1, 'stab', 1, 2], ['b', 2, 'block', 0, 2], ['a', 1, 'stab', 0, 2], ['out', 0, 'sparse', 1, 1]]
    },
    {
      // half-time dubstep: snare on three, a wobble bass that talks, a square-wave hook on top
      name: 'Shark Tank', bpm: 140, lv: 0.46, laps: 1, swing: 0, echo: 0.75, lead: 'chip', comp: 'chip', bass: 'wob', rhy: 'hook', drops: 0.1, bubbles: 0.1, drums: 'step', pad: 0.7,
      scale: [65, 67, 68, 70, 72, 75, 77, 79, 80, 82], end: [65, 68, 72, 77],
      ch: {
        Fm9: { b: 41, v: [56, 60, 63, 67] }, Db7: { b: 37, v: [56, 60, 61, 65] }, Ab7: { b: 44, v: [55, 60, 63, 67] },
        Eb6: { b: 39, v: [55, 58, 60, 63] }, Cm7: { b: 36, v: [55, 58, 63, 67] }, Bbm9: { b: 46, v: [56, 60, 61, 65] }
      },
      sec: {
        intro: ['Fm9', 'Db7', 'Ab7', 'Eb6', 'Fm9', 'Db7', 'Ab7', 'Eb6'],
        a: ['Fm9', 'Fm9', 'Db7', 'Db7', 'Ab7', 'Ab7', 'Eb6', 'Cm7'],
        b: ['Bbm9', 'Db7', 'Fm9', 'Cm7', 'Bbm9', 'Db7', 'Eb6', 'Eb6'],
        rise: ['Db7', 'Db7', 'Eb6', 'Eb6'],
        out: ['Fm9', 'Db7', 'Fm9', 'Fm9']
      },
      form: [['intro', 0, 'arp16', 0, 1, 0, 'rise'], ['a', 1, 'stab', 0, 2, 0, 'drop hit'], ['a', 1, 'stab', 0, 2, 0, 'drop'], ['b', 2, 'arp16', 1, 1, 'ep'], ['rise', 0, 'arp16', 0, 1, 0, 'rise'],
        ['a', 1, 'stab', 0, 2, 0, 'drop hit'], ['a', 1, 'gate', 0, 2, 0, 'drop'], ['out', 0, 'sparse', 1, 0, 'ep']]
    },
    {
      // round 4, after C418: a music box over slow felt chords, the koi turning under it
      name: 'Koi Floor', bpm: 60, lv: 1.95, laps: 1, swing: 0, echo: 0.75, lead: 'mbox', comp: 'felt', bass: 'felt', rhy: 'still', drops: 0.5, bubbles: 0.2, pad: 0.7, tape: 1,
      scale: [64, 66, 68, 71, 73, 75, 76, 78, 80, 83], end: [68, 71, 76, 80],
      ch: {
        E9: { b: 40, v: [56, 59, 63, 66] }, A9: { b: 45, v: [56, 59, 61, 64] }, Csm9: { b: 37, v: [52, 56, 59, 63] },
        Fsm11: { b: 42, v: [57, 59, 61, 64] }, Bsus: { b: 47, v: [52, 54, 59, 61] }, G7M: { b: 43, v: [54, 59, 62, 66], s: [7, 11, 2, 6, 9] }
      },
      sec: {
        intro: ['E9', 'E9', 'A9', 'A9'],
        a: ['E9', 'E9', 'Csm9', 'Csm9', 'A9', 'A9', 'Bsus', 'Bsus'],
        b: ['Fsm11', 'Fsm11', 'A9', 'A9', 'G7M', 'G7M', 'Bsus', 'Bsus'],
        out: ['A9', 'Bsus', 'E9', 'E9']
      },
      form: [['intro', 0, 'drift'], ['a', 1, 'felt'], ['a', 1, 'felt', 1], ['b', 2, 'drift', 1], ['a', 1, 'felt'], ['out', 0, 'drift', 1]]
    },
    {
      // round 4: felt piano tune over brushes and a soft electric piano, the C418 feel at walking speed
      name: 'Water Cooler', bpm: 92, lv: 0.75, laps: 2, swing: 0.1, echo: 0.5, lead: 'felt', comp: 'ep', bass: 'pulse', rhy: 'mid', drops: 0.2, bubbles: 0.15, drums: 'brush', pad: 0.5, tape: 1,
      scale: [70, 72, 74, 77, 79, 81, 82, 84, 86, 89], end: [70, 74, 77, 82],
      ch: {
        Bb9: { b: 46, v: [57, 60, 62, 65] }, Gm9: { b: 43, v: [58, 62, 65, 69] }, Eb9: { b: 39, v: [55, 58, 62, 65] },
        F6s: { b: 41, v: [55, 58, 62, 65] }, Dm7: { b: 38, v: [53, 57, 60, 65] }, Cm9: { b: 36, v: [55, 58, 62, 63] }, Gb9: { b: 42, v: [53, 56, 58, 61], s: [6, 10, 1, 3, 8] }
      },
      sec: {
        intro: ['Bb9', 'Eb9', 'Bb9', 'Eb9'],
        a: ['Bb9', 'Gm9', 'Eb9', 'F6s', 'Bb9', 'Dm7', 'Cm9', 'F6s'],
        b: ['Eb9', 'Dm7', 'Cm9', 'Gm9', 'Eb9', 'F6s', 'Gb9', 'F6s'],
        out: ['Eb9', 'F6s', 'Bb9', 'Bb9']
      },
      form: [['intro', 0, 'sparse', 0, 1], ['a', 1, 'stab', 0, 2], ['a', 1, 'arp', 1, 2], ['b', 2, 'block', 1, 2], ['a', 1, 'stab', 0, 2], ['out', 0, 'sparse', 1, 1]]
    },
    {
      // round 4, icy electro after Crystal Castles: bit-crushed square arps, four on the floor, glitch stutters
      name: 'Static Reef', bpm: 150, lv: 0.4, laps: 1, swing: 0, echo: 0.5, lead: 'crush', comp: 'crush', bass: 'saw8', rhy: 'busy', drops: 0.05, bubbles: 0.12, drums: 'castle', pad: 0.6, glitch: 0.35,
      scale: [64, 66, 67, 69, 71, 74, 76, 78, 79, 81], end: [64, 67, 71, 76],
      ch: {
        Em: { b: 40, v: [59, 64, 67, 71] }, C7M: { b: 36, v: [59, 64, 67, 71] }, G6: { b: 43, v: [59, 62, 64, 67] },
        D6: { b: 38, v: [57, 62, 66, 69] }, Am: { b: 45, v: [57, 60, 64, 69] }, B7: { b: 47, v: [57, 59, 63, 66], s: [11, 3, 6, 9, 0] }
      },
      sec: {
        intro: ['Em', 'C7M', 'G6', 'D6'],
        a: ['Em', 'C7M', 'G6', 'D6', 'Em', 'C7M', 'Am', 'B7'],
        b: ['C7M', 'D6', 'Em', 'Em', 'C7M', 'D6', 'B7', 'B7'],
        cut: ['Am', 'Am', 'B7', 'B7'],
        out: ['Em', 'C7M', 'Em', 'Em']
      },
      form: [['intro', 0, 'arp16', 0, 1, 0, ''], ['intro', 0, 'arp16', 0, 1, 0, 'drop rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['a', 1, 'arp16', 0, 2, 0, 'drop'], ['b', 2, 'gate', 1, 2, 0, 'drop'],
        ['cut', 0, 'arp16', 0, 0, 0, 'rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['b', 2, 'arp16', 1, 2, 0, 'drop'], ['out', 0, 'sparse', 0, 1, 0, '']]
    },
    {
      // round 4, after C418's quiet ones: deep and slow, chords that drift in, glass mallets, bubbles from the tank floor
      name: 'Deep Tank', bpm: 54, lv: 1.6, laps: 1, swing: 0, echo: 0.75, lead: 'felt', comp: 'felt', bass: 'felt', rhy: 'still', drops: 0.35, bubbles: 0.6, pad: 1.2, tape: 1,
      scale: [62, 64, 65, 67, 69, 72, 74, 76, 77, 81], end: [62, 65, 69, 74],
      ch: {
        Dm9: { b: 38, v: [53, 57, 60, 64] }, F7M: { b: 41, v: [57, 60, 64, 67] }, C9: { b: 36, v: [55, 58, 62, 64] },
        Bb11: { b: 46, v: [57, 62, 64, 65] }, Am7: { b: 45, v: [55, 60, 64, 67] }, G9: { b: 43, v: [53, 57, 59, 62] }
      },
      sec: {
        intro: ['Dm9', 'Dm9', 'Bb11', 'Bb11'],
        a: ['Dm9', 'Dm9', 'F7M', 'F7M', 'C9', 'C9', 'Bb11', 'Bb11'],
        b: ['G9', 'G9', 'Bb11', 'Bb11', 'Am7', 'Am7', 'C9', 'C9'],
        out: ['Bb11', 'C9', 'Dm9', 'Dm9']
      },
      form: [['intro', 0, 'drift'], ['a', 1, 'drift'], ['a', 1, 'felt', 1], ['b', 2, 'drift', 1, 0, 'vibe'], ['a', 1, 'felt', 1], ['out', 0, 'drift', 1]]
    },
    {
      // round 4, hyper fast after Crystal Castles: crushed lead, broken beat, 808s that slide, stutters everywhere
      name: 'Riptide', bpm: 168, lv: 0.36, laps: 1, swing: 0, echo: 0.5, lead: 'crush', comp: 'chip', bass: '808', rhy: 'hook', drops: 0.1, bubbles: 0.15, drums: 'castle2', pad: 0.6, glitch: 0.5,
      scale: [69, 71, 72, 74, 76, 79, 81, 83, 84, 86], end: [69, 72, 76, 81],
      ch: {
        Am: { b: 45, v: [57, 60, 64, 69] }, F7M: { b: 41, v: [57, 60, 64, 65] }, C6: { b: 36, v: [57, 60, 64, 67] },
        G6: { b: 43, v: [55, 59, 62, 64] }, Dm9: { b: 38, v: [57, 60, 62, 65] }, E7: { b: 40, v: [56, 59, 62, 64], s: [4, 8, 11, 2, 9] }
      },
      sec: {
        intro: ['Am', 'F7M', 'C6', 'G6'],
        a: ['Am', 'F7M', 'C6', 'G6', 'Am', 'F7M', 'Dm9', 'E7'],
        b: ['F7M', 'G6', 'Am', 'Am', 'F7M', 'G6', 'E7', 'E7'],
        out: ['Am', 'F7M', 'Am', 'Am']
      },
      form: [['intro', 0, 'arp', 1, 1, 0, ''], ['intro', 0, 'arp16', 0, 1, 0, 'rise'], ['a', 1, 'arp16', 0, 2, 0, 'drop hit'], ['a', 1, 'gate', 1, 2, 0, 'drop'], ['b', 2, 'stab', 1, 2, 'crush', 'drop'],
        ['intro', 0, 'arp16', 1, 0, 0, 'rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['b', 2, 'stab', 1, 2, 'crush', 'drop'], ['out', 0, 'sparse', 1, 1, 0, '']]
    },
    // ---------- round 8: eight more for the rotation, same recipe, same inspirations ----------
    {
      // after C418: a music box over felt chords, D major with the bright lydian fourth, a pond at closing time
      name: 'Lily Pad', bpm: 66, lv: 1.9, laps: 1, swing: 0, echo: 0.75, lead: 'mbox', comp: 'felt', bass: 'felt', rhy: 'still', drops: 0.3, bubbles: 0.15, pad: 0.6, tape: 1,
      scale: [62, 64, 66, 69, 71, 73, 74, 76, 78, 81], end: [66, 69, 74, 78],
      ch: {
        Dmaj9: { b: 38, v: [54, 57, 61, 64] }, G69: { b: 43, v: [55, 59, 62, 64] }, Bm11: { b: 47, v: [54, 57, 62, 64] },
        Em9: { b: 40, v: [55, 59, 62, 66] }, Asus: { b: 45, v: [57, 62, 64, 69] }
      },
      sec: {
        intro: ['Dmaj9', 'Dmaj9', 'G69', 'G69'],
        a: ['Dmaj9', 'Dmaj9', 'Bm11', 'Bm11', 'G69', 'G69', 'Asus', 'Asus'],
        b: ['Em9', 'Em9', 'G69', 'G69', 'Bm11', 'Bm11', 'Asus', 'Asus'],
        out: ['G69', 'Asus', 'Dmaj9', 'Dmaj9']
      },
      form: [['intro', 0, 'drift'], ['a', 1, 'felt'], ['b', 2, 'drift', 1], ['out', 0, 'drift', 1]]
    },
    {
      // trip-hop after Portishead: a slow swung break, vinyl dust, electric piano, a vibraphone in a cold room
      name: 'Bubble Wrap', bpm: 80, lv: 0.6, laps: 1, swing: 0.1, echo: 0.75, lead: 'vibe', comp: 'ep', bass: 'sub', rhy: 'slow', drops: 0.2, bubbles: 0.1, drums: 'break', pad: 0.5, crackle: 1,
      scale: [60, 62, 63, 65, 67, 68, 70, 72, 74, 75], end: [60, 63, 67, 72],
      ch: {
        Cm9: { b: 36, v: [55, 58, 62, 63] }, Abmaj7: { b: 44, v: [56, 60, 63, 67] }, Fm9: { b: 41, v: [56, 60, 63, 67] },
        G7b9: { b: 43, v: [53, 56, 59, 62], s: [7, 11, 2, 5, 8] }, Ebmaj7: { b: 39, v: [55, 58, 62, 63] }, Dm7b5: { b: 38, v: [53, 56, 60, 62] }
      },
      sec: {
        intro: ['Cm9', 'Cm9', 'Abmaj7', 'G7b9'],
        a: ['Cm9', 'Cm9', 'Abmaj7', 'Abmaj7', 'Fm9', 'Fm9', 'G7b9', 'G7b9'],
        b: ['Ebmaj7', 'Ebmaj7', 'Dm7b5', 'G7b9', 'Cm9', 'Abmaj7', 'Fm9', 'G7b9'],
        out: ['Cm9', 'Abmaj7', 'Cm9', 'Cm9']
      },
      form: [['intro', 0, 'sparse', 0, 1], ['a', 1, 'stab', 0, 2], ['b', 2, 'block', 1, 2], ['out', 0, 'sparse', 1, 1]]
    },
    {
      // after C418: glass vibraphone over chords that drift in, an old screensaver left running in an empty office
      name: 'Screensaver', bpm: 70, lv: 1.5, laps: 1, swing: 0, echo: 0.75, lead: 'vibe', comp: 'felt', bass: 'felt', rhy: 'still', drops: 0.25, bubbles: 0.25, pad: 0.8, tape: 1,
      scale: [63, 65, 68, 70, 72, 75, 77, 80, 82, 84], end: [63, 68, 72, 75],
      ch: {
        Abmaj9: { b: 44, v: [55, 60, 63, 70] }, Dbmaj7: { b: 37, v: [53, 56, 60, 67] }, Fm11: { b: 41, v: [56, 58, 60, 63] },
        Ebsus: { b: 39, v: [56, 58, 63, 65] }, Cm7: { b: 36, v: [55, 58, 63, 67] }, Bbm9: { b: 46, v: [56, 60, 61, 65] }
      },
      sec: {
        intro: ['Abmaj9', 'Abmaj9', 'Dbmaj7', 'Dbmaj7'],
        a: ['Abmaj9', 'Abmaj9', 'Fm11', 'Fm11', 'Dbmaj7', 'Dbmaj7', 'Ebsus', 'Ebsus'],
        b: ['Bbm9', 'Bbm9', 'Cm7', 'Cm7', 'Dbmaj7', 'Dbmaj7', 'Ebsus', 'Ebsus'],
        out: ['Dbmaj7', 'Ebsus', 'Abmaj9', 'Abmaj9']
      },
      form: [['intro', 0, 'drift'], ['a', 1, 'drift'], ['b', 2, 'felt', 1], ['out', 0, 'drift', 1]]
    },
    {
      // walking speed after C418's warmer ones: plucked glass over brushes, a bouncing bass, one borrowed chord
      name: 'Kelp Forest', bpm: 96, lv: 0.85, laps: 1, swing: 0.12, echo: 0.5, lead: 'pluck', comp: 'ep', bass: 'bounce', rhy: 'mid', drops: 0.15, bubbles: 0.15, drums: 'brush', pad: 0.45, tape: 1,
      scale: [67, 69, 71, 74, 76, 78, 79, 81, 83, 86], end: [67, 71, 74, 79],
      ch: {
        Gmaj9: { b: 43, v: [54, 57, 59, 62] }, Em9: { b: 40, v: [55, 59, 62, 66] }, Cmaj9: { b: 36, v: [55, 59, 62, 64] },
        D6: { b: 38, v: [54, 57, 59, 62] }, Am7: { b: 45, v: [55, 60, 64, 67] }, Bm7: { b: 47, v: [54, 57, 62, 66] }, Bb9: { b: 46, v: [53, 56, 60, 62], s: [10, 2, 5, 0, 8] }
      },
      sec: {
        intro: ['Gmaj9', 'Cmaj9', 'Gmaj9', 'Cmaj9'],
        a: ['Gmaj9', 'Em9', 'Cmaj9', 'D6', 'Gmaj9', 'Bm7', 'Am7', 'D6'],
        b: ['Cmaj9', 'Bm7', 'Am7', 'Em9', 'Cmaj9', 'D6', 'Bb9', 'D6'],
        out: ['Cmaj9', 'D6', 'Gmaj9', 'Gmaj9']
      },
      form: [['intro', 0, 'sparse', 0, 1], ['a', 1, 'stab', 0, 2], ['b', 2, 'arp', 1, 2], ['a', 1, 'block', 0, 2], ['out', 0, 'sparse', 1, 1]]
    },
    {
      // half-time dubstep, Shark Tank's little brother: wobble bass, square-wave hook, snare on three, G minor
      name: 'Pressure Wash', bpm: 140, lv: 0.46, laps: 1, swing: 0, echo: 0.75, lead: 'chip', comp: 'chip', bass: 'wob', rhy: 'hook', drops: 0.1, bubbles: 0.1, drums: 'step', pad: 0.7,
      scale: [67, 69, 70, 72, 74, 77, 79, 81, 82, 84], end: [67, 70, 74, 79],
      ch: {
        Gm9: { b: 43, v: [58, 62, 65, 69] }, Ebmaj7: { b: 39, v: [58, 62, 63, 67] }, Bb6: { b: 46, v: [58, 62, 65, 67] },
        F6: { b: 41, v: [57, 60, 62, 65] }, Cm9: { b: 36, v: [55, 58, 62, 63] }, D7: { b: 38, v: [54, 57, 60, 62], s: [2, 6, 9, 0, 7] }
      },
      sec: {
        intro: ['Gm9', 'Ebmaj7', 'Bb6', 'F6', 'Gm9', 'Ebmaj7', 'Bb6', 'F6'],
        a: ['Gm9', 'Gm9', 'Ebmaj7', 'Ebmaj7', 'Cm9', 'Cm9', 'D7', 'D7'],
        b: ['Ebmaj7', 'F6', 'Gm9', 'Gm9', 'Ebmaj7', 'F6', 'D7', 'D7'],
        rise: ['Cm9', 'Cm9', 'D7', 'D7'],
        out: ['Gm9', 'Ebmaj7', 'Gm9', 'Gm9']
      },
      form: [['intro', 0, 'arp16', 0, 1, 0, 'rise'], ['a', 1, 'stab', 0, 2, 0, 'drop hit'], ['a', 1, 'gate', 0, 2, 0, 'drop'], ['b', 2, 'arp16', 1, 1, 'ep'], ['rise', 0, 'arp16', 0, 1, 0, 'rise'],
        ['a', 1, 'stab', 0, 2, 0, 'drop hit'], ['out', 0, 'sparse', 1, 0, 'ep']]
    },
    {
      // dubstep on a trap kit: 808s that slide, hi-hat rolls, a crushed chord gate and a chip hook, D minor
      name: 'Overflow', bpm: 150, lv: 0.42, laps: 1, swing: 0, echo: 0.5, lead: 'chip', comp: 'crush', bass: '808', rhy: 'busy', drops: 0.05, bubbles: 0.12, drums: 'trap', pad: 0.6, glitch: 0.3,
      scale: [62, 64, 65, 67, 69, 72, 74, 76, 77, 79], end: [62, 65, 69, 74],
      ch: {
        Dm: { b: 38, v: [57, 62, 65, 69] }, Bb7M: { b: 46, v: [58, 62, 65, 69] }, Gm7: { b: 43, v: [58, 62, 65, 67] },
        A7: { b: 45, v: [55, 61, 64, 67], s: [9, 1, 4, 7] }, F: { b: 41, v: [57, 60, 65, 69] }, C6: { b: 36, v: [57, 60, 64, 67] }
      },
      sec: {
        intro: ['Dm', 'Bb7M', 'Gm7', 'A7'],
        a: ['Dm', 'Bb7M', 'F', 'C6', 'Dm', 'Bb7M', 'Gm7', 'A7'],
        b: ['Bb7M', 'C6', 'Dm', 'Dm', 'Gm7', 'Bb7M', 'A7', 'A7'],
        out: ['Dm', 'Bb7M', 'Dm', 'Dm']
      },
      form: [['intro', 0, 'arp', 1, 1, 0, ''], ['intro', 0, 'arp16', 0, 1, 0, 'rise'], ['a', 1, 'arp16', 0, 2, 0, 'drop hit'], ['a', 1, 'gate', 1, 2, 0, 'drop'], ['b', 2, 'stab', 1, 2, 'crush', 'drop'],
        ['intro', 0, 'arp16', 1, 0, 0, 'rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['out', 0, 'sparse', 1, 1, 0, '']]
    },
    {
      // icy electro after Crystal Castles: bit-crushed everything, four on the floor, a saw bass, stutters, B minor
      name: 'Neon Koi', bpm: 160, lv: 0.38, laps: 1, swing: 0, echo: 0.5, lead: 'crush', comp: 'crush', bass: 'saw8', rhy: 'busy', drops: 0.05, bubbles: 0.12, drums: 'castle', pad: 0.6, glitch: 0.4,
      scale: [71, 73, 74, 76, 78, 81, 83, 85, 86, 88], end: [71, 74, 78, 83],
      ch: {
        Bm: { b: 47, v: [59, 62, 66, 71] }, G7M: { b: 43, v: [59, 62, 66, 67] }, D6: { b: 38, v: [57, 62, 66, 71] },
        A6: { b: 45, v: [57, 61, 64, 66] }, Em: { b: 40, v: [59, 64, 67, 71] }, Fs7: { b: 42, v: [58, 61, 64, 66], s: [6, 10, 1, 4] }
      },
      sec: {
        intro: ['Bm', 'G7M', 'D6', 'A6'],
        a: ['Bm', 'G7M', 'D6', 'A6', 'Bm', 'G7M', 'Em', 'Fs7'],
        b: ['G7M', 'A6', 'Bm', 'Bm', 'G7M', 'A6', 'Fs7', 'Fs7'],
        cut: ['Em', 'Em', 'Fs7', 'Fs7'],
        out: ['Bm', 'G7M', 'Bm', 'Bm']
      },
      form: [['intro', 0, 'arp16', 0, 1, 0, ''], ['intro', 0, 'arp16', 0, 1, 0, 'drop rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['a', 1, 'arp16', 0, 2, 0, 'drop'], ['b', 2, 'gate', 1, 2, 0, 'drop'],
        ['cut', 0, 'arp16', 0, 0, 0, 'rise'], ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['b', 2, 'arp16', 1, 2, 0, 'drop'], ['out', 0, 'sparse', 0, 1, 0, '']]
    },
    {
      // rave-floor dubstep: four-on-the-floor kick under a wobble bass, a phrygian turn, E minor
      name: 'Sump Pump', bpm: 145, lv: 0.45, laps: 1, swing: 0, echo: 0.75, lead: 'chip', comp: 'chip', bass: 'wob', rhy: 'hook', drops: 0.1, bubbles: 0.15, drums: 'rave', pad: 0.7,
      scale: [64, 66, 67, 69, 71, 74, 76, 78, 79, 81], end: [64, 67, 71, 76],
      ch: {
        Em9: { b: 40, v: [55, 59, 62, 66] }, Cmaj7: { b: 36, v: [55, 59, 64, 67] }, Am9: { b: 45, v: [55, 59, 60, 64] },
        B7: { b: 47, v: [57, 59, 63, 66], s: [11, 3, 6, 9, 0] }, Fmaj7: { b: 41, v: [57, 60, 64, 65], s: [5, 9, 0, 4, 7] }, D6: { b: 38, v: [57, 59, 62, 66] }
      },
      sec: {
        intro: ['Em9', 'Cmaj7', 'Am9', 'B7', 'Em9', 'Cmaj7', 'Fmaj7', 'B7'],
        a: ['Em9', 'Em9', 'Cmaj7', 'Cmaj7', 'Am9', 'Am9', 'B7', 'B7'],
        b: ['Cmaj7', 'D6', 'Em9', 'Em9', 'Fmaj7', 'Fmaj7', 'B7', 'B7'],
        rise: ['Am9', 'Am9', 'B7', 'B7'],
        out: ['Em9', 'Cmaj7', 'Em9', 'Em9']
      },
      form: [['intro', 0, 'gate', 0, 1, 0, 'rise'], ['a', 1, 'stab', 0, 2, 0, 'drop hit'], ['b', 2, 'arp16', 1, 2, 0, 'drop'], ['rise', 0, 'arp16', 0, 1, 0, 'rise'],
        ['a', 1, 'gate', 0, 2, 0, 'drop hit'], ['b', 2, 'stab', 1, 2, 0, 'drop'], ['out', 0, 'sparse', 1, 0, 'ep']]
    },
  ];
  // the fault song, round 4: impending doom, played on glass. A D minor string ostinato over an organ pedal, a timpani heartbeat,
  // a choir that breathes in, and the old Dies Irae chant on glass bells and celesta. It builds the longer the line stays down.
  const FS = {
    name: 'The Deep End', bpm: 66, lv: 0.85, laps: 1, swing: 0, echo: 0.6, classical: 1,
    ch: {
      Dm: { b: 38, v: [57, 62, 65, 69] }, Bb: { b: 34, v: [58, 62, 65, 70] }, Gm: { b: 31, v: [55, 58, 62, 67] }, A7: { b: 33, v: [55, 61, 64, 69] },
      Eb: { b: 39, v: [55, 58, 63, 67] }, DmF: { b: 41, v: [57, 62, 65, 69] }, A: { b: 33, v: [57, 61, 64, 69] }
    },
    sec: {
      intro: ['Dm', 'Dm', 'Dm', 'A7'],
      a: ['Dm', 'Bb', 'Gm', 'A7', 'Dm', 'Eb', 'A7', 'A7'],
      b: ['Gm', 'DmF', 'Eb', 'A7', 'Bb', 'Gm', 'A7', 'A']
    },
    form: [['intro'], ['a'], ['b'], ['a'], ['b']]
  };
  // round 8: three more dark ones for when the line is down. An alarm picks one (never the one from last time),
  // plays its intro once, then loops the rest until the fault is cleared.
  const FAULTS = [FS, {
    // a slow heartbeat under sonar pings and a far-off horn, a theremin that can't find home, C sharp minor
    name: 'Low Tide', bpm: 72, lv: 0.7, laps: 1, swing: 0, echo: 0.75, lead: 'theremin', comp: 'felt', bass: 'sub', rhy: 'slow', drops: 0.4, bubbles: 0.3, drums: 'heart', pad: 1.0, dread: 1,
    scale: [61, 63, 64, 66, 68, 69, 71, 73, 75, 76], end: [61, 64, 68, 73],
    ch: {
      Csm: { b: 37, v: [56, 61, 64, 68] }, Amaj7: { b: 45, v: [56, 61, 64, 69] }, Dmaj7: { b: 38, v: [57, 61, 62, 66], s: [2, 6, 9, 1] },
      Gs7: { b: 44, v: [56, 60, 63, 66], s: [8, 0, 3, 6] }, Fsm: { b: 42, v: [57, 61, 66, 69] }
    },
    sec: {
      intro: ['Csm', 'Csm', 'Dmaj7', 'Csm'],
      a: ['Csm', 'Csm', 'Amaj7', 'Amaj7', 'Fsm', 'Fsm', 'Gs7', 'Gs7'],
      b: ['Dmaj7', 'Dmaj7', 'Csm', 'Csm', 'Amaj7', 'Fsm', 'Gs7', 'Gs7']
    },
    form: [['intro', 0, 'drift', 0, 1, 0, 'sting'], ['a', 1, 'drift', 0, 2, 0, 'klax'], ['b', 2, 'felt', 1, 2, 0, 'klax']]
  }, {
    // impending doom on glass again, in E minor and slower: organ pedal, timpani, strings, a choir, and an original
    // eight-note motif on celesta and bells instead of the old chant. It builds the longer the line stays down
    name: 'Pressure Drop', bpm: 60, lv: 0.85, laps: 1, swing: 0, echo: 0.6, classical: 1, tonic: 40, dom: 35,
    motif: [76, 79, 78, 75, 76, 71, 72, 71],
    ch: {
      Em: { b: 40, v: [59, 64, 67, 71] }, C: { b: 36, v: [60, 64, 67, 72] }, Am: { b: 45, v: [57, 60, 64, 69] }, B7: { b: 35, v: [59, 63, 66, 69] },
      F: { b: 41, v: [57, 60, 65, 69] }, EmG: { b: 43, v: [59, 64, 67, 71] }, B: { b: 35, v: [59, 63, 66, 71] }
    },
    sec: {
      intro: ['Em', 'Em', 'Em', 'B7'],
      a: ['Em', 'C', 'Am', 'B7', 'Em', 'F', 'B7', 'B7'],
      b: ['Am', 'EmG', 'F', 'B7', 'C', 'Am', 'B7', 'B']
    },
    form: [['intro'], ['a'], ['b']]
  }, {
    // dark electro after Crystal Castles' slow ones: a crushed lead, a trap pulse, sonar, stutters in the dark, F minor
    name: 'Dead Air', bpm: 90, lv: 0.55, laps: 1, swing: 0, echo: 0.6, lead: 'crush', comp: 'felt', bass: 'sub', rhy: 'slow', drops: 0.3, bubbles: 0.35, drums: 'trap', pad: 0.9, glitch: 0.3, dread: 1,
    scale: [65, 67, 68, 70, 72, 73, 75, 77, 79, 80], end: [65, 68, 72, 77],
    ch: {
      Fm: { b: 41, v: [56, 60, 65, 68] }, Db7M: { b: 37, v: [56, 60, 61, 65] }, Bbm: { b: 46, v: [58, 61, 65, 70] },
      C7b9: { b: 36, v: [55, 58, 61, 64], s: [0, 4, 7, 10, 1] }, Gb: { b: 42, v: [58, 61, 66, 70], s: [6, 10, 1, 5] }
    },
    sec: {
      intro: ['Fm', 'Fm', 'Gb', 'C7b9'],
      a: ['Fm', 'Fm', 'Db7M', 'Db7M', 'Bbm', 'Bbm', 'C7b9', 'C7b9'],
      b: ['Gb', 'Gb', 'Fm', 'Fm', 'Db7M', 'Bbm', 'C7b9', 'C7b9']
    },
    form: [['intro', 0, 'sparse', 0, 1, 0, 'sting'], ['a', 1, 'arp', 0, 2, 0, 'klax'], ['b', 2, 'gate', 1, 2, 0, ''], ['a', 1, 'drift', 1, 1, 0, 'klax']]
  }];
  let FCUR = FS, FBAG = [];
  function pickFault() {
    if (!FBAG.length) { FBAG = FAULTS.slice(); for (let i = FBAG.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [FBAG[i], FBAG[j]] = [FBAG[j], FBAG[i]]; } if (FBAG[FBAG.length - 1] === FCUR) FBAG.unshift(FBAG.pop()); }
    return (FCUR = FBAG.pop());
  }
  const N = SONGS.length;
  const LENS = SONGS.map(S => S.form.reduce((a, f) => a + S.sec[f[0]].length, 0));
  const SPAN = SONGS.map((S, i) => LENS[i] * S.laps);
  const CYCLE = SPAN.reduce((a, b) => a + b, 0);
  const timing = S => { const SPB = 60 / S.bpm; return { SPB, BAR: 4 * SPB, E8: SPB / 2, S16: SPB / 4 }; };
  // round 6: shuffle. Each lap through all the songs gets its own random order (new every page load),
  // and a lap never starts with the song the last one ended on. Next moves to the next song in that order.
  const SHUF = Math.floor(Math.random() * 4294967296) >>> 0, ORDERS = [];
  function orderOf(lap) {
    for (let L = ORDERS.length; L <= lap; L++) {
      let z = (SHUF + L * 2654435761) >>> 0; const r = () => (z = (z * 1664525 + 1013904223) >>> 0) / 4294967296;
      const o = [...Array(N).keys()]; for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
      if (L > 0 && N > 1 && o[0] === ORDERS[L - 1][N - 1]) [o[0], o[1]] = [o[1], o[0]];
      ORDERS.push(o);
    }
    return ORDERS[lap];
  }
  const lapOf = n => Math.max(0, Math.floor(n / CYCLE));
  // first bar of song i in the lap that bar n is in
  const startOf = (i, n) => { const L = lapOf(n || 0), O = orderOf(L); let s = L * CYCLE; for (let k = 0; O[k] !== i; k++) s += SPAN[O[k]]; return s; };
  // first bar of the song after the one bar n is in
  const nextStart = n => { const L = lapOf(n), O = orderOf(L); let s = L * CYCLE; for (let k = 0; k < N; k++) { s += SPAN[O[k]]; if (s > n) return s; } return (L + 1) * CYCLE; };
  const pace = S => (S.bpm <= 64 ? 'slow' : S.bpm >= 130 ? 'fast' : S.bpm >= 96 ? 'upbeat' : 'easy');

  let ctx = null, out = null, master = null, verb = null, echo = null, noise = null, wn = null, pw = null, soft = null, grit = null;
  // each play gets its own bus, so turning music off stops everything it queued and a quick off/on never stacks two layers
  let ses = null; const sessions = new Set();
  let timer = null, chk = null, on = false, vol = 0.5, muted = false, blocked = false, notes = 0;
  let nextBar = 0, barN = 0, seed = 7, tunes = null, cur = 0, lastSong = null, marks = [], LV = 1; // LV: the song's level, set per bar
  // fault: the alarm is up and the fault song has the floor. back: the song and bar to pick up after it. calm: when the alarm went quiet
  let fault = false, fN = 0, back = null, calm = 0;
  const CALM_MS = 1500; // the alarm has to stay clear this long before the old song comes back

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s) { if (s.vol != null) vol = Math.min(1, Math.max(0, +s.vol || 0)); muted = !!s.mute; const k = Math.floor(+s.song || 0); cur = k >= 0 && k < N ? k : 0; return !!s.on; }
    } catch (e) { /* storage off */ }
    return false;
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify({ on, vol, mute: muted, song: cur })); } catch (e) { /* storage off */ } }
  load();
  // how loud the master should be right now: muted is silent, the song still runs underneath
  const level = () => (muted ? 0 : vol * 0.9);
  function ramp(sec) { if (!ctx || !master || !on) return; const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(level(), t + sec); }
  cur = orderOf(0)[0]; // a random song first, every time the page loads

  function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  const pick = a => a[Math.floor(rng() * a.length)];

  // ---------- audio graph ----------
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no Web Audio');
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.knee.value = 12; comp.attack.value = 0.01; comp.release.value = 0.3;
    master.connect(comp); comp.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = 1; out.connect(master);
    // room: a made-up 3.4 s hall
    verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * t); d[i] = lp * Math.pow(1 - t, 2.6) * (i < 300 ? i / 300 : 1); }
    }
    verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.55; verb.connect(vg); vg.connect(master);
    // echo with a dark feedback; each song sets its own delay time
    echo = ctx.createDelay(2); echo.delayTime.value = 0.6;
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2400;
    echo.connect(elp); elp.connect(fb); fb.connect(echo);
    const eg = ctx.createGain(); eg.gain.value = 0.5; elp.connect(eg); eg.connect(master); eg.connect(verb);
    // piano tone: a few soft harmonics
    const h = [0, 1, 0.5, 0.22, 0.16, 0.07, 0.05, 0.025, 0.015], re = new Float32Array(h.length), im = new Float32Array(h);
    pw = ctx.createPeriodicWave(re, im);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    // plain white noise for the drums
    wn = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const wd = wn.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    // drive curves for the fast songs: soft saturation and a harder growl
    const curve = k => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; };
    soft = curve(1.8); grit = curve(5);
  }
  function shaper(c) { const w = ctx.createWaveShaper(); w.curve = c; return w; }

  function newSession() {
    const S = { bus: ctx.createGain(), vs: ctx.createGain(), es: ctx.createGain(), srcs: new Set(), dead: false };
    S.bus.connect(out); S.vs.connect(verb); S.es.connect(echo);
    sessions.add(S); return S;
  }
  function endSession(S) {
    const t = ctx.currentTime; S.dead = true;
    [S.bus, S.vs, S.es].forEach(g => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.5); });
    S.srcs.forEach(x => { if (x._end > t + 0.55) try { x.stop(t + 0.55); } catch (e) { /* already done */ } });
    setTimeout(() => { [S.bus, S.vs, S.es].forEach(g => { try { g.disconnect(); } catch (e) { /* gone */ } }); }, 900);
    if (!S.srcs.size) sessions.delete(S);
  }
  function play(x, t, end) {
    const S = ses; x._end = end; S.srcs.add(x);
    x.onended = () => { S.srcs.delete(x); if (S.dead && !S.srcs.size) sessions.delete(S); };
    x.start(t); x.stop(end);
  }
  function voiceOut(t, end, pan, wet, dly) {
    const g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    g.gain.value = LV;
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(ses.bus); } else g.connect(ses.bus);
    const s = ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(ses.vs);
    if (dly) { const d = ctx.createGain(); d.gain.value = dly; g.connect(d); d.connect(ses.es); }
    setTimeout(() => { try { g.disconnect(); } catch (e) { /* gone */ } }, Math.max(0, (end - ctx.currentTime) * 1000 + 300));
    return g;
  }
  function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }

  // ---------- sounds ----------
  function piano(t, m, vel, dur, pan, dly) {
    const f = mtof(m), pk = 0.2 * vel, tau = Math.min(2.6, Math.max(0.5, 1.7 * Math.sqrt(262 / f))), rel = t + Math.max(dur, 0.35), end = rel + 0.8;
    const g = voiceOut(t, end, pan || 0, 0.42, dly || 0);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(Math.min(11000, f * (3 + vel * 7)), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, 260), t + 1.4);
    lp.connect(g);
    const a = ctx.createGain(); a.connect(lp);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 0.006);
    a.gain.setTargetAtTime(pk * 0.42, t + 0.006, 0.09);
    a.gain.setTargetAtTime(0.0001, t + 0.3, tau);
    a.gain.setTargetAtTime(0, rel, 0.14);
    [0, 1.6].forEach((c, i) => {
      const o = ctx.createOscillator(); o.setPeriodicWave(pw); o.frequency.value = f; o.detune.value = c;
      const og = ctx.createGain(); og.gain.value = i ? 0.35 : 0.65; o.connect(og); og.connect(a);
      play(o, t, end);
    });
    // soft hammer
    const n = ctx.createBufferSource(); n.buffer = noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(6000, f * 5); bp.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.05 * vel;
    n.connect(bp); bp.connect(ng); ng.connect(g); play(n, t, t + 0.05);
    notes++;
  }

  // electric piano: two-operator FM with a little tine ping on the attack
  function ep(t, m, vel, dur, pan, dly) {
    const f = mtof(m), pk = 0.15 * vel, rel = t + Math.max(dur, 0.25), end = rel + 0.9;
    const g = voiceOut(t, end, pan || 0, 0.38, dly || 0), a = ctx.createGain(); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 0.005);
    a.gain.setTargetAtTime(pk * 0.35, t + 0.005, 0.5); a.gain.setTargetAtTime(0, rel, 0.18);
    const c = osc('sine', f), md = osc('sine', f), mg = ctx.createGain();
    mg.gain.setValueAtTime(f * (0.6 + 1.6 * vel), t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.9);
    md.connect(mg); mg.connect(c.frequency); c.connect(a);
    play(c, t, end); play(md, t, end);
    if (f * 14 < 15000) {
      const tn = osc('sine', f * 14), tg = ctx.createGain();
      tg.gain.setValueAtTime(0.25 * vel, t); tg.gain.setTargetAtTime(0, t + 0.002, 0.015);
      tn.connect(tg); tg.connect(a); play(tn, t, t + 0.15);
    }
    notes++;
  }

  // glass mallet: short (pluck) or long with a slow wobble (vibes)
  function mallet(t, m, vel, pan, dly, tau, trem) {
    const f = mtof(m), end = t + tau * 5 + 0.15, g = voiceOut(t, end, pan || 0, 0.45, dly || 0), a = ctx.createGain(); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.12 * vel, t + 0.003); a.gain.setTargetAtTime(0, t + 0.003, tau);
    let into = a;
    if (trem) {
      const tg = ctx.createGain(); tg.gain.value = 0.8; tg.connect(a); into = tg;
      const l = osc('sine', trem), ld = ctx.createGain(); ld.gain.value = 0.2; l.connect(ld); ld.connect(tg.gain); play(l, t, end);
    }
    [[1, 1, 0], [4, 0.28, tau * 0.18], [9.2, 0.06, 0.02]].forEach(([r, lv, d]) => {
      if (f * r > 15000) return;
      const o = osc('sine', f * r), og = ctx.createGain();
      og.gain.setValueAtTime(lv, t); if (d) og.gain.setTargetAtTime(0, t + 0.002, d);
      o.connect(og); og.connect(into); play(o, t, end);
    });
    notes++;
  }

  function bell(t, m, vel, pan) {
    const f = mtof(m), end = t + 3.2, g = voiceOut(t, end, pan, 0.7, 0.55);
    const c = ctx.createOscillator(), md = ctx.createOscillator(), mg = ctx.createGain(), a = ctx.createGain();
    c.frequency.value = f; md.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.6);
    md.connect(mg); mg.connect(c.frequency); c.connect(a); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.06 * vel, t + 0.004); a.gain.setTargetAtTime(0, t + 0.004, 0.7);
    play(c, t, end); play(md, t, end);
    notes++;
  }

  function pad(t, ch, dur, lv) {
    const end = t + dur + 2, g = voiceOut(t, end, 0, 0.8, 0), pk = 0.014 * (lv || 1);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760; lp.Q.value = 0.5; lp.connect(g);
    const a = ctx.createGain(); a.connect(lp);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 1.2); a.gain.setValueAtTime(pk, t + dur); a.gain.linearRampToValueAtTime(0, t + dur + 1.6);
    ch.v.forEach((m, i) => [-7, 7].forEach(dt => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt;
      o.connect(a); play(o, t, end);
    }));
    notes++;
  }

  function bass(t, m, dur) {
    const end = t + dur + 1, g = voiceOut(t, end, 0, 0.12, 0);
    const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sine'; o.frequency.value = mtof(m);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.1, t + 0.05); a.gain.setTargetAtTime(0.045, t + 0.05, 0.8); a.gain.setTargetAtTime(0, t + dur, 0.25);
    o.connect(a); a.connect(g); play(o, t, end);
    notes++;
  }

  function drop(t, pan) {
    const g = voiceOut(t, t + 0.5, pan, 0.6, 0.3), o = ctx.createOscillator(), a = ctx.createGain(), f = 700 + rng() * 600;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.06);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.025, t + 0.004); a.gain.setTargetAtTime(0, t + 0.01, 0.03);
    o.connect(a); a.connect(g); play(o, t, t + 0.3);
  }

  function bubbles(t, k, pan, hi) {
    for (let j = 0, tt = t; j < k; j++, tt += 0.06 + rng() * 0.08) {
      const f = (hi ? 900 : 450) + rng() * 500 + j * (hi ? 60 : 0);
      const g = voiceOut(tt, tt + 0.4, pan + (rng() - 0.5) * 0.4, 0.5, 0.25), o = osc('sine', f), a = ctx.createGain();
      o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 1.9, tt + 0.08);
      a.gain.setValueAtTime(0, tt); a.gain.linearRampToValueAtTime(0.014, tt + 0.004); a.gain.setTargetAtTime(0, tt + 0.01, 0.035);
      o.connect(a); a.connect(g); play(o, tt, tt + 0.25);
    }
  }

  // ---------- drums (quick songs only, kept soft) ----------
  function hiss(t, dur, type, fq, q, peak, tau, pan, wet, att) {
    const g = voiceOut(t, t + dur, pan, wet, 0), n = ctx.createBufferSource(); n.buffer = wn;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = fq; f.Q.value = q;
    const a = ctx.createGain(), at = att || 0.002;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(peak, t + at); a.gain.setTargetAtTime(0, t + at, tau);
    n.connect(f); f.connect(a); a.connect(g); play(n, t, t + dur);
    notes++;
  }
  function kick(t, vel) {
    const g = voiceOut(t, t + 0.6, 0, 0.04, 0), o = osc('sine', 120), a = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.3 * vel, t + 0.004); a.gain.setTargetAtTime(0, t + 0.02, 0.09);
    o.connect(a); a.connect(g); play(o, t, t + 0.6);
    notes++;
  }
  const hat = (t, v, open) => hiss(t, open ? 0.4 : 0.12, 'highpass', 7500, 0.7, 0.03 * v, open ? 0.09 : 0.022, 0.25, 0.15);
  const shaker = (t, v) => hiss(t, 0.12, 'bandpass', 5200, 1.1, 0.018 * v, 0.028, -0.3, 0.1, 0.012);
  const clap = (t, v) => [0, 0.011, 0.023].forEach((d, i) => hiss(t + d, i === 2 ? 0.35 : 0.05, 'bandpass', 1500, 0.9, 0.07 * v, i === 2 ? 0.07 : 0.008, 0.05, 0.45));
  function snap(t, v) {
    hiss(t, 0.2, 'bandpass', 2600, 1.4, 0.06 * v, 0.035, 0.1, 0.35);
    const g = voiceOut(t, t + 0.1, 0.1, 0.2, 0), o = osc('triangle', 380), a = ctx.createGain();
    a.gain.setValueAtTime(0.05 * v, t); a.gain.setTargetAtTime(0, t + 0.001, 0.012);
    o.connect(a); a.connect(g); play(o, t, t + 0.1);
  }
  // ---------- fast song sounds ----------
  // square-wave lead with a little pitch blip on the front, like an old console turned up loud
  function chip(t, m, vel, dur, pan, dly) {
    const f = mtof(m), rel = t + Math.max(dur, 0.06), end = rel + 0.12, g = voiceOut(t, end, pan || 0, 0.22, dly || 0), pk = 0.032 * vel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(8000, f * 6); lp.Q.value = 0.7; lp.connect(g);
    const a = ctx.createGain(); a.connect(lp);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 0.004); a.gain.setTargetAtTime(pk * 0.55, t + 0.004, 0.07); a.gain.setTargetAtTime(0, rel, 0.03);
    [0, 9].forEach(dt => {
      const o = osc('square', f); o.detune.value = dt;
      o.frequency.setValueAtTime(f * 2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.016);
      o.connect(a); play(o, t, end);
    });
    notes++;
  }
  // wobble bass: a growling saw through a filter that opens and shuts in time with the beat
  function wob(t, m, dur, rate, shape) {
    const f = mtof(m), end = t + dur + 0.06, g = voiceOut(t, end, 0, 0.03, 0), a = ctx.createGain(); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.1, t + 0.006); a.gain.setValueAtTime(0.1, t + Math.max(0.01, dur - 0.02)); a.gain.linearRampToValueAtTime(0, t + dur + 0.03);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.value = 650;
    const sh = shaper(grit); lp.connect(sh); sh.connect(a);
    const l = osc(shape || 'sine', rate), ld = ctx.createGain(); ld.gain.value = 560; l.connect(ld); ld.connect(lp.frequency); play(l, t, end);
    const s1 = osc('sawtooth', f), s2 = osc('square', f); s2.detune.value = 11; s1.connect(lp); s2.connect(lp); play(s1, t, end); play(s2, t, end);
    const sub = osc('sine', f / 2), sg = ctx.createGain(); sg.gain.value = 0.7; sub.connect(sg); sg.connect(a); play(sub, t, end);
    notes++;
  }
  // pumping octave saw bass for the electro song
  function sawb(t, m, dur) {
    const f = mtof(m), end = t + dur + 0.05, g = voiceOut(t, end, 0, 0.03, 0), a = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(260, t + dur * 0.8);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.085, t + 0.004); a.gain.setTargetAtTime(0, t + dur * 0.6, 0.03);
    const o = osc('sawtooth', f), o2 = osc('sawtooth', f); o2.detune.value = -12;
    o.connect(lp); o2.connect(lp); lp.connect(a); a.connect(g); play(o, t, end); play(o2, t, end);
    notes++;
  }
  // distorted 808: a long sine boom that can slide in from the last note
  function b808(t, m, dur, from) {
    const f = mtof(m), end = t + dur + 0.1, g = voiceOut(t, end, 0, 0.02, 0), a = ctx.createGain(), sh = shaper(soft), og = ctx.createGain();
    const o = osc('sine', f), st = from ? mtof(from) : f * 1.7;
    o.frequency.setValueAtTime(st, t); o.frequency.exponentialRampToValueAtTime(f, t + (from ? 0.09 : 0.03));
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + 0.004); a.gain.setTargetAtTime(0.6, t + 0.02, 0.3); a.gain.setTargetAtTime(0, t + dur, 0.05);
    og.gain.value = 0.15;
    o.connect(a); a.connect(sh); sh.connect(og); og.connect(g); play(o, t, end);
    notes++;
  }
  function kickH(t, v) {
    const g = voiceOut(t, t + 0.5, 0, 0.03, 0), o = osc('sine', 170), a = ctx.createGain(), sh = shaper(soft), og = ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.003); a.gain.setTargetAtTime(0, t + 0.05, 0.1);
    og.gain.value = 0.36; o.connect(a); a.connect(sh); sh.connect(og); og.connect(g); play(o, t, t + 0.5);
    hiss(t, 0.03, 'highpass', 3000, 0.7, 0.05 * v, 0.006, 0, 0);
    notes++;
  }
  function snareH(t, v) {
    hiss(t, 0.4, 'bandpass', 1900, 0.8, 0.14 * v, 0.1, 0, 0.45);
    hiss(t, 0.3, 'highpass', 5000, 0.7, 0.05 * v, 0.06, 0.1, 0.25);
    const g = voiceOut(t, t + 0.2, 0, 0.25, 0), o = osc('triangle', 240), a = ctx.createGain();
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.05);
    a.gain.setValueAtTime(0.14 * v, t); a.gain.setTargetAtTime(0, t + 0.002, 0.045);
    o.connect(a); a.connect(g); play(o, t, t + 0.2);
  }
  // white noise sweeping up into a drop, and the crash that lands it
  function riser(t, dur) {
    const g = voiceOut(t, t + dur + 0.2, 0, 0.5, 0.3), n = ctx.createBufferSource(); n.buffer = wn; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.08, t + dur); a.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    n.connect(f); f.connect(a); a.connect(g); play(n, t, t + dur + 0.1);
    notes++;
  }
  function impact(t) {
    kickH(t, 1);
    const g = voiceOut(t, t + 1.6, 0, 0.6, 0), n = ctx.createBufferSource(); n.buffer = wn; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4500;
    const a = ctx.createGain(); a.gain.setValueAtTime(0.07, t); a.gain.setTargetAtTime(0, t + 0.01, 0.35);
    n.connect(f); f.connect(a); a.connect(g); play(n, t, t + 1.6);
  }

  // ---------- round 4 sounds ----------
  // felt piano: the hammers wrapped in felt, so a soft thump, a dark tone and a long tail. TAPE adds a slow wow, like old tape
  let TAPE = 0;
  function felt(t, m, vel, dur, pan, dly) {
    const f = mtof(m), pk = 0.2 * vel, tau = Math.min(3.4, Math.max(0.8, 2.3 * Math.sqrt(262 / f))), rel = t + Math.max(dur * 1.6, 0.9), end = rel + 1.2;
    const g = voiceOut(t, end, pan || 0, 0.55, dly || 0);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3;
    lp.frequency.setValueAtTime(Math.min(5200, f * (1.6 + vel * 3.2)), t); lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.2, 220), t + 2.2); lp.connect(g);
    const a = ctx.createGain(); a.connect(lp);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 0.014);
    a.gain.setTargetAtTime(pk * 0.5, t + 0.014, 0.16); a.gain.setTargetAtTime(0.0001, t + 0.4, tau); a.gain.setTargetAtTime(0, rel, 0.3);
    [0, 2.4].forEach((c, i) => {
      const o = ctx.createOscillator(); o.setPeriodicWave(pw); o.frequency.value = f; o.detune.value = c;
      if (TAPE) { const l = osc('sine', 0.45 + i * 0.13), ld = ctx.createGain(); ld.gain.value = 5; l.connect(ld); ld.connect(o.detune); play(l, t, end); }
      const og = ctx.createGain(); og.gain.value = i ? 0.3 : 0.7; o.connect(og); og.connect(a); play(o, t, end);
    });
    const n = ctx.createBufferSource(); n.buffer = noise;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 700;
    const ng = ctx.createGain(); ng.gain.value = 0.06 * vel; n.connect(nf); nf.connect(ng); ng.connect(g); play(n, t, t + 0.05);
    notes++;
  }
  // music box: a bright tine with a clangy overtone that dies fast
  function mbox(t, m, vel, pan, dly) {
    const f = mtof(m + 12), end = t + 2.4, g = voiceOut(t, end, pan || 0, 0.6, dly || 0.4), a = ctx.createGain(); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.09 * vel, t + 0.002); a.gain.setTargetAtTime(0, t + 0.002, 0.55);
    [[1, 1, 0], [3.01, 0.22, 0.12], [5.43, 0.12, 0.05], [8.9, 0.05, 0.02]].forEach(([r, lv, d]) => {
      if (f * r > 15000) return;
      const o = osc('sine', f * r), og = ctx.createGain(); og.gain.setValueAtTime(lv, t); if (d) og.gain.setTargetAtTime(0, t + 0.002, d);
      o.connect(og); og.connect(a); play(o, t, end);
    });
    notes++;
  }
  // theremin: a sine that slides up from the last note it played and sings with a slow vibrato
  let therLast = 0;
  function theremin(t, m, vel, dur, pan, dly) {
    const f = mtof(m), from = therLast || f, rel = t + Math.max(dur * 1.4, 0.5), end = rel + 0.5; therLast = f;
    const g = voiceOut(t, end, pan || 0, 0.6, dly || 0.35), a = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(g); a.connect(lp);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.06 * vel, t + 0.09); a.gain.setValueAtTime(0.06 * vel, rel); a.gain.linearRampToValueAtTime(0, rel + 0.3);
    const o = osc('sine', from), o2 = osc('triangle', from); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.14);
    o2.frequency.setValueAtTime(from, t); o2.frequency.exponentialRampToValueAtTime(f, t + 0.14);
    const vb = osc('sine', 5.6), vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(f * 0.012, t + 0.5); vb.connect(vd); vd.connect(o.frequency); vd.connect(o2.frequency);
    const g2 = ctx.createGain(); g2.gain.value = 0.25; o.connect(a); o2.connect(g2); g2.connect(a);
    play(o, t, end); play(o2, t, end); play(vb, t, end);
    notes++;
  }
  // bit-crushed square: a staircase wave shaper knocks it down to a few bits, so it fizzes like a broken game console
  let crushC = null;
  function crush(t, m, vel, dur, pan, dly) {
    if (!crushC) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.round(x * 4) / 4; } crushC = c; }
    const f = mtof(m), rel = t + Math.max(dur, 0.05), end = rel + 0.1, g = voiceOut(t, end, pan || 0, 0.2, dly || 0), pk = 0.03 * vel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 8); lp.connect(g);
    const sh = shaper(crushC); sh.connect(lp);
    const a = ctx.createGain(); a.connect(sh);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk * 9, t + 0.003); a.gain.setTargetAtTime(pk * 5, t + 0.003, 0.06); a.gain.setTargetAtTime(0, rel, 0.025);
    const o = osc('square', f), o2 = osc('sawtooth', f); o2.detune.value = -14;
    o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
    const mg = ctx.createGain(); mg.gain.value = 0.02; o.connect(mg); o2.connect(mg); mg.connect(a); play(o, t, end); play(o2, t, end);
    notes++;
  }
  // a quick stutter: the same note chopped into 32nds, sometimes jumping an octave
  function stutter(t, m, n, step, pan) { for (let i = 0; i < n; i++) crush(t + i * step, m + (i % 3 === 2 ? 12 : 0), 0.7 - i * 0.05, step * 0.6, pan); }
  // tape hiss and vinyl crackle beds, very quiet
  function tapeBed(t, dur) { hiss(t, dur, 'lowpass', 3200, 0.3, 0.0045, dur, 0, 0.1, dur * 0.4); }
  function crackle(t, dur) {
    hiss(t, dur, 'bandpass', 1800, 0.4, 0.004, dur, 0, 0.05, dur * 0.3);
    for (let i = 0, k = 6 + Math.floor(rng() * 10); i < k; i++) hiss(t + rng() * dur, 0.01, 'highpass', 2500 + rng() * 3000, 0.8, 0.02 + rng() * 0.03, 0.002, (rng() - 0.5), 0.02, 0.0005);
  }
  // round, sliding sub bass for the trip-hop song
  function subb(t, m, dur, from) {
    const f = mtof(m), end = t + dur + 0.3, g = voiceOut(t, end, 0, 0.05, 0), a = ctx.createGain(), o = osc('sine', from ? mtof(from) : f), o2 = osc('triangle', f);
    o.frequency.setValueAtTime(from ? mtof(from) : f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.13, t + 0.02); a.gain.setTargetAtTime(0.08, t + 0.02, 0.4); a.gain.setTargetAtTime(0, t + dur, 0.12);
    const g2 = ctx.createGain(); g2.gain.value = 0.15; o2.connect(g2); g2.connect(a); o.connect(a); a.connect(g); play(o, t, end); play(o2, t, end);
    notes++;
  }
  // dusty kick and snare for the break, darker and rounder than the electro ones
  function kickD(t, v) {
    const g = voiceOut(t, t + 0.5, 0, 0.05, 0), o = osc('sine', 95), a = ctx.createGain(), sh = shaper(soft), og = ctx.createGain();
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.005); a.gain.setTargetAtTime(0, t + 0.03, 0.11);
    og.gain.value = 0.3; o.connect(a); a.connect(sh); sh.connect(og); og.connect(g); play(o, t, t + 0.5);
    hiss(t, 0.06, 'lowpass', 900, 0.7, 0.04 * v, 0.015, 0, 0);
    notes++;
  }
  function snareD(t, v) {
    hiss(t, 0.35, 'bandpass', 1300, 0.7, 0.11 * v, 0.085, 0.05, 0.5);
    hiss(t, 0.2, 'lowpass', 4200, 0.5, 0.05 * v, 0.05, 0.05, 0.3);
    const g = voiceOut(t, t + 0.15, 0, 0.3, 0), o = osc('triangle', 200), a = ctx.createGain();
    o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.05);
    a.gain.setValueAtTime(0.1 * v, t); a.gain.setTargetAtTime(0, t + 0.002, 0.04); o.connect(a); a.connect(g); play(o, t, t + 0.15);
  }
  // brushes: a soft swish with a slow attack
  const brush = (t, v) => hiss(t, 0.35, 'bandpass', 3200, 0.6, 0.035 * v, 0.1, 0.2, 0.3, 0.04);
  // crushed noise snare and a short hard kick for the electro songs
  function snareC(t, v) {
    if (!crushC) crush(t, 60, 0, 0.01, 0); // builds the curve
    const g = voiceOut(t, t + 0.3, 0, 0.3, 0), n = ctx.createBufferSource(); n.buffer = wn;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6;
    const sh = shaper(crushC), a = ctx.createGain(), og = ctx.createGain(); og.gain.value = 0.25;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.5 * v, t + 0.002); a.gain.setTargetAtTime(0, t + 0.004, 0.06);
    n.connect(f); f.connect(a); a.connect(sh); sh.connect(og); og.connect(g); play(n, t, t + 0.3);
    notes++;
  }

  // ---------- doom orchestra for the fault song ----------
  // strings: three detuned saws, short and dug in for the ostinato, or long and swelling
  function strings(t, m, vel, dur, pan, long) {
    const f = mtof(m), rel = t + dur, end = rel + (long ? 1.2 : 0.25), g = voiceOut(t, end, pan || 0, 0.5, 0), a = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.setValueAtTime(900 + vel * 2200, t); lp.connect(g); a.connect(lp);
    const pk = 0.022 * vel;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + (long ? 0.35 : 0.012));
    if (!long) a.gain.setTargetAtTime(pk * 0.4, t + 0.012, 0.06);
    a.gain.setValueAtTime(long ? pk : pk * 0.4, rel); a.gain.linearRampToValueAtTime(0, rel + (long ? 1.0 : 0.12));
    [-9, 0, 8].forEach(dt => { const o = osc('sawtooth', f); o.detune.value = dt; o.connect(a); play(o, t, end); });
    notes++;
  }
  // pipe organ: a few sine ranks (16', 8', 4', a quint) with a slow swell
  function organ(t, m, dur, lv) {
    const f = mtof(m), end = t + dur + 1.4, g = voiceOut(t, end, 0, 0.7, 0), a = ctx.createGain(), pk = 0.05 * (lv || 1);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 0.4); a.gain.setValueAtTime(pk, t + dur); a.gain.linearRampToValueAtTime(0, t + dur + 1.2);
    a.connect(g);
    [[0.5, 0.8], [1, 1], [1.5, 0.3], [2, 0.45], [4, 0.12]].forEach(([r, lv2]) => { const o = osc('sine', f * r), og = ctx.createGain(); og.gain.value = lv2; o.connect(og); og.connect(a); play(o, t, end); });
    notes++;
  }
  // timpani: a tuned boom that sags a little, with a skin slap on top
  function timp(t, m, v) {
    const f = mtof(m), g = voiceOut(t, t + 2.2, 0, 0.6, 0), o = osc('sine', f * 1.04), o2 = osc('sine', f * 1.5), a = ctx.createGain();
    o.frequency.setValueAtTime(f * 1.04, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.32 * v, t + 0.006); a.gain.setTargetAtTime(0, t + 0.02, 0.55);
    const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(a); o.connect(a); a.connect(g); play(o, t, t + 2.2); play(o2, t, t + 2.2);
    hiss(t, 0.08, 'lowpass', 1200, 0.6, 0.05 * v, 0.02, 0, 0.3);
    notes++;
  }
  // choir: saws through two vowel formants (an "ah"), breathing in slowly
  function choir(t, ch, dur, lv) {
    const end = t + dur + 2.2, g = voiceOut(t, end, 0, 0.85, 0), pk = 0.012 * (lv || 1), a = ctx.createGain();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(pk, t + 1.4); a.gain.setValueAtTime(pk, t + dur); a.gain.linearRampToValueAtTime(0, t + dur + 1.8);
    [[750, 6, 1], [1150, 7, 0.6], [2600, 9, 0.2]].forEach(([fq, q, lv2]) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fq; b.Q.value = q; const bg = ctx.createGain(); bg.gain.value = lv2 * 3; a.connect(b); b.connect(bg); bg.connect(g); });
    ch.v.slice(0, 3).forEach((m, i) => [-6, 6].forEach(dt => {
      const o = osc('sawtooth', mtof(m)), vb = osc('sine', 4.8 + i * 0.3), vd = ctx.createGain(); o.detune.value = dt; vd.gain.value = 9;
      vb.connect(vd); vd.connect(o.detune); o.connect(a); play(o, t, end); play(vb, t, end);
    }));
    notes++;
  }
  // celesta: a glassy bell hammer, cleaner and shorter than the lobby bells
  function celesta(t, m, vel, pan) {
    const f = mtof(m), end = t + 2.2, g = voiceOut(t, end, pan || 0, 0.6, 0.45), a = ctx.createGain(); a.connect(g);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.09 * vel, t + 0.002); a.gain.setTargetAtTime(0, t + 0.002, 0.5);
    [[1, 1, 0], [4, 0.3, 0.08], [2, 0.18, 0.3]].forEach(([r, lv, d]) => { if (f * r > 15000) return; const o = osc('sine', f * r), og = ctx.createGain(); og.gain.setValueAtTime(lv, t); if (d) og.gain.setTargetAtTime(0, t + 0.002, d); o.connect(og); og.connect(a); play(o, t, end); });
    notes++;
  }
  // Dies Irae, the plainchant (public domain), in D minor: F E F D E C D D
  const DIES = [77, 76, 77, 74, 76, 72, 74, 74];
  function doomBar(w, t0) {
    const S = w.S, T = timing(S), n = w.n, lvl = n < 4 ? 0 : n < 12 ? 1 : n < 20 ? 2 : 3, sec = w.f[0], ch = S.ch[S.sec[sec][w.bar]];
    const TON = S.tonic || 38, DOM = S.dom || 33, MOT = S.motif || DIES;
    LV = S.lv * [1, 0.8, 0.72, 0.62][lvl];
    marks.push({ t: t0, i: -1, n });
    if (w.songStart) { echo.delayTime.setValueAtTime(T.SPB * S.echo, t0); sting(t0); }
    // organ pedal: the bass note held under everything, with a low D doubling it once things get going
    organ(t0, ch.b, T.BAR * 0.98, 0.7 + 0.15 * lvl);
    if (lvl >= 2 && ch.b !== TON) organ(t0, TON, T.BAR * 0.98, 0.35);
    // timpani heartbeat on the tonic and the fifth, lub-dub, faster and louder as it builds
    timp(t0, TON, 0.55 + 0.15 * lvl); timp(t0 + T.S16 * 1.3, DOM, 0.35 + 0.1 * lvl);
    if (lvl >= 1) { timp(t0 + T.SPB * 2, TON, 0.45 + 0.1 * lvl); timp(t0 + T.SPB * 2 + T.S16 * 1.3, DOM, 0.3 + 0.1 * lvl); }
    if (lvl >= 3 && w.bar % 4 === 3) for (let k = 0; k < 8; k++) timp(t0 + T.SPB * 2 + k * T.S16, TON, 0.25 + k * 0.08);
    // choir breathes in from the second level, the low strings dig in with the ostinato
    if (lvl >= 1 || w.bar % 2 === 0) choir(t0, ch, T.BAR, lvl ? 0.8 + 0.25 * lvl : 0.5);
    if (lvl >= 1) {
      const r = ch.b + 12, pat = lvl >= 2 ? [0, 0, 7, 0, 0, 7, 12, 7, 0, 0, 7, 0, 1, 0, 7, 0] : [0, -1, 7, -1, 0, -1, 7, -1, 0, -1, 7, -1, 0, -1, 12, -1];
      pat.forEach((iv, k) => { if (iv >= 0) strings(t0 + k * T.S16, r + iv, (k % 4 === 0 ? 0.9 : 0.6) * (0.7 + 0.15 * lvl), T.S16 * 0.7, -0.3 + (k % 2) * 0.2, false); });
    }
    // high strings hold the chord at the top level, trembling
    if (lvl >= 3) ch.v.forEach((m, i) => strings(t0 + i * 0.02, m + 12, 0.55, T.BAR * 0.95, (i - 1.5) * 0.4, true));
    // the chant on glass: two bars of it, then two bars of quiet, from the third level on
    if (lvl >= 2 && w.bar % 4 < 2) {
      const half = w.bar % 4;
      for (let k = 0; k < 4; k++) { const m = MOT[half * 4 + k], d = k === 3 && half === 1 ? T.SPB * 2 : T.SPB; celesta(t0 + k * T.SPB, m, 0.85, -0.2); bell(t0 + k * T.SPB + 0.01, m + 12, 0.55, 0.3); if (lvl >= 3) strings(t0 + k * T.SPB, m - 12, 0.6, d * 0.95, 0, true); }
    }
    // the tank is still there: a few bubbles and a cold glass ping
    if (rng() < 0.45) bubbles(t0 + rng() * T.BAR * 0.6, 3 + Math.floor(rng() * 4), (rng() - 0.5) * 1.4, false);
    if (lvl < 2 && w.bar % 2 === 1) celesta(t0 + T.SPB * 3, ch.v[3] + 12, 0.5, 0.4);
    return T.BAR;
  }

  // ---------- fault song sounds ----------
  // sonar: two close sines that beat against each other, with a long echo
  function sonar(t, pan) {
    const g = voiceOut(t, t + 2.6, pan, 0.7, 0.75), a = ctx.createGain();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.05, t + 0.005); a.gain.setTargetAtTime(0, t + 0.01, 0.45);
    [1318.5, 1324].forEach(f => { const o = osc('sine', f); o.connect(a); play(o, t, t + 2.6); });
    a.connect(g); notes++;
  }
  // an alarm horn somewhere down the hall: two notes a tritone apart, muffled and far away
  function klaxon(t) {
    [[392, 0], [554.4, 0.55]].forEach(([f, d]) => {
      const g = voiceOut(t + d, t + d + 1.6, 0.35, 0.95, 0.2), o = osc('triangle', f), o2 = osc('sawtooth', f * 1.003), a = ctx.createGain();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.6;
      a.gain.setValueAtTime(0, t + d); a.gain.linearRampToValueAtTime(0.03, t + d + 0.05); a.gain.setValueAtTime(0.03, t + d + 0.42); a.gain.linearRampToValueAtTime(0, t + d + 0.52);
      o.connect(bp); o2.connect(bp); bp.connect(a); a.connect(g); play(o, t + d, t + d + 0.6); play(o2, t + d, t + d + 0.6);
    });
    notes++;
  }
  // the moment a fault hits: a low boom, a cold bell cluster and a burst of bubbles
  function sting(t) {
    const g = voiceOut(t, t + 3, 0, 0.6, 0), o = osc('sine', 70), a = ctx.createGain();
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(32, t + 1.2);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.35, t + 0.01); a.gain.setTargetAtTime(0, t + 0.05, 0.5);
    o.connect(a); a.connect(g); play(o, t, t + 3);
    [84, 85, 79].forEach((m, i) => bell(t + 0.04 + i * 0.07, m, 0.9, (i - 1) * 0.6));
    bubbles(t + 0.1, 7, 0, false);
  }

  function drums(t0, S, T, lvl, n) {
    if (!S.drums || !lvl) return;
    if (S.drums === 'break' || S.drums === 'brush' || S.drums === 'castle' || S.drums === 'castle2') return kit4(t0, S, T, lvl, n);
    if (S.drums === 'step' || S.drums === 'rave' || S.drums === 'trap' || S.drums === 'heart') return heavy(t0, S, T, lvl, n);
    for (let k = 0; k < 16; k++) {
      const t = t0 + k * T.S16 + (k % 4 === 2 ? T.E8 * S.swing : k % 2 ? T.S16 * S.swing : 0);
      if (S.drums === 'groove') {
        if (k === 0 || (lvl > 1 && (k === 8 || (k === 14 && n % 2)))) kick(t, k ? 0.8 : 1);
        if (lvl > 1 && (k === 4 || k === 12)) clap(t, 0.9);
        if (lvl > 1 && k % 4 === 2) hat(t, 0.8, k === 14 && n % 2 === 0);
        shaker(t, k % 4 === 2 ? 1 : k % 2 ? 0.45 : 0.7);
      } else {
        if (k === 0 || (lvl > 1 && k === 10)) kick(t, k ? 0.6 : 0.85);
        if (lvl > 1 && k === 8) snap(t, 0.8);
        if (lvl > 1 && (k === 6 || k === 14)) hat(t, 0.5, false);
        if (k % 2 === 0) shaker(t, k % 4 === 2 ? 0.9 : 0.5);
      }
    }
  }

  // round 4 kits: a dusty trip-hop break, brushes, and two crushed electro kits
  function kit4(t0, S, T, lvl, n) {
    for (let k = 0; k < 16; k++) {
      const t = t0 + k * T.S16 + (k % 2 ? T.S16 * S.swing : 0);
      if (S.drums === 'break') {
        if (k === 0 || (lvl > 1 && (k === 7 || (k === 10 && n % 2)))) kickD(t, k ? 0.8 : 1);
        if (lvl > 1 && (k === 4 || k === 12)) snareD(t, 1);
        if (lvl > 1 && k === 15 && n % 4 === 3) snareD(t, 0.4);
        if (k % 2 === 0) hat(t, k % 4 === 2 ? 0.7 : 0.45, false);
      } else if (S.drums === 'brush') {
        if (k === 0 || (lvl > 1 && k === 8)) kick(t, k ? 0.55 : 0.75);
        if (lvl > 1 && (k === 4 || k === 12)) brush(t, 1);
        if (k % 2 === 0) shaker(t, k % 4 === 2 ? 0.8 : 0.45);
      } else if (S.drums === 'castle') {
        if (k % 4 === 0) kickH(t, 0.9);
        if (lvl > 1 && (k === 4 || k === 12)) snareC(t, 1);
        if (k % 2 === 0) hat(t, k % 4 === 2 ? 1.1 : 0.6, k === 14);
        if (lvl > 1 && n % 4 === 3 && k >= 12) snareC(t + T.S16 / 2, 0.5);
      } else {
        if (k === 0 || k === 3 || (lvl > 1 && (k === 6 || k === 10 || (k === 11 && n % 2)))) kickH(t, 1);
        if (lvl > 1 && k === 4) snareC(t, 1);
        if (lvl > 1 && k === 12) { snareC(t, 1); snareH(t, 0.5); }
        hat(t, k % 2 ? 0.5 : 0.85, false);
        if (lvl > 1 && n % 2 && k >= 13) snareC(t + T.S16 / 2, 0.45);
      }
    }
  }
  function heavy(t0, S, T, lvl, n) {
    for (let k = 0; k < 16; k++) {
      const t = t0 + k * T.S16;
      if (S.drums === 'step') {
        // half time: kick on one, snare on three
        if (k === 0 || (lvl > 1 && ((k === 10 && n % 2) || (k === 7 && n % 4 === 3)))) kickH(t, 1);
        if (lvl > 1 && k === 8) snareH(t, 1);
        if (k % 2 === 0) hat(t, k % 4 === 2 ? 1.3 : 0.8, false);
        if (lvl > 1 && k % 2 && rng() < 0.45) hat(t, 0.5, false);
      } else if (S.drums === 'rave') {
        if (k % 4 === 0) kickH(t, 0.95);
        if (lvl > 1 && (k === 4 || k === 12)) clap(t, 1.1);
        if (k % 4 === 2) hat(t, 1.3, true);
        if (lvl > 1 && k % 2) hat(t, 0.6, false);
      } else if (S.drums === 'trap') {
        if (k === 0 || (lvl > 1 && (k === 6 || (k === 11 && n % 2)))) kickH(t, 1);
        if (lvl > 1 && k === 8) { snareH(t, 1); clap(t, 0.7); }
        hat(t, k % 2 ? 0.55 : 0.9, false);
        if (lvl > 1 && n % 2 && k >= 12) hat(t + T.S16 / 2, 0.6, false); // rolls
      } else if (S.drums === 'heart') {
        // a slow heartbeat, lub-dub, and a quiet tick on the off beats
        if (k === 0) kick(t, 0.9);
        if (k === 1) kick(t + T.S16 * 0.4, 0.55);
        if (lvl > 1 && k === 8 && n % 2) kick(t, 0.6);
        if (lvl > 1 && k % 4 === 2) snap(t, 0.25);
      }
    }
  }

  // ---------- the tunes ----------
  const SOUND = {
    piano: (t, m, v, d, pan, dl) => piano(t, m, v, d, pan, dl),
    ep: (t, m, v, d, pan, dl) => ep(t, m, v, d, pan, dl),
    pluck: (t, m, v, d, pan, dl) => mallet(t, m, v, pan, dl, 0.28, 0),
    vibe: (t, m, v, d, pan, dl) => mallet(t, m, v, pan, dl, 1.1, 4.6),
    chip: (t, m, v, d, pan, dl) => chip(t, m, v, d, pan, dl),
    felt: (t, m, v, d, pan, dl) => felt(t, m, v, d, pan, dl),
    mbox: (t, m, v, d, pan, dl) => mbox(t, m, v, pan, dl),
    theremin: (t, m, v, d, pan, dl) => theremin(t, m, v, d, pan, dl),
    crush: (t, m, v, d, pan, dl) => crush(t, m, v, d, pan, dl)
  };
  function near(m, set) { let b = set[0]; set.forEach(x => { if (Math.abs(x - m) < Math.abs(b - m)) b = x; }); return b; }
  function phrase(S, sec) {
    // a phrase of 8 bars, bars 1/3/5 share a rhythm so it hangs together
    const R = RHY[S.rhy], P = S.scale, r0 = pick(R), r1 = pick(R), r2 = pick(R), rhy = [r0, r1, r0, r2, r0, r1, pick(R), [1, 0, 0, 0, 0, 0, 0, 0]];
    let i = 3 + Math.floor(rng() * 3);
    return S.sec[sec].map((cn, bar) => {
      const ch = S.ch[cn], tones = P.filter(m => ch.v.concat([ch.b]).some(c => (m - c) % 12 === 0));
      const okay = ch.s ? m => ch.s.includes(m % 12) : null;
      const room = okay ? [...Array(P[P.length - 1] - P[0] + 1).keys()].map(k => P[0] + k).filter(okay) : null;
      return rhy[bar].map((hit, s) => {
        if (!hit) return 0;
        i = Math.max(0, Math.min(P.length - 1, i + pick([-2, -1, -1, 0, 1, 1, 2])));
        let m = P[i];
        if (s % 4 === 0 && tones.length) { m = near(m, tones); i = Math.max(0, P.indexOf(m)); }
        if (bar === 7) m = near(m, S.end);
        if (okay && !okay(m)) m = near(m, room);
        return m;
      });
    });
  }
  function newTunes(S) { tunes = { 1: phrase(S, 'a'), 2: phrase(S, 'b') }; }

  function where(n) {
    const O = orderOf(lapOf(n));
    let k = ((n % CYCLE) + CYCLE) % CYCLE, s = 0;
    while (k >= SPAN[O[s]]) { k -= SPAN[O[s]]; s++; }
    const i = O[s], S = SONGS[i], inLap = k % LENS[i];
    let j = 0, r = inLap;
    while (r >= S.sec[S.form[j][0]].length) { r -= S.sec[S.form[j][0]].length; j++; }
    return { i, S, f: S.form[j], bar: r, first: inLap === 0, songStart: k === 0, n };
  }
  const plan = n => where(n).i;
  // the fault song: its intro once, then the rest of its form on a loop
  function whereF(n) {
    const F = FCUR, FLEN = r => F.sec[r[0]].length, FINTRO = FLEN(F.form[0]), FLOOP = F.form.slice(1).reduce((a, r) => a + FLEN(r), 0);
    let k = n, j = 0;
    if (k >= FINTRO) { k = (k - FINTRO) % FLOOP; j = 1; }
    while (k >= FLEN(F.form[j])) { k -= FLEN(F.form[j]); j++; }
    // a tune starts at the top of each section that has one
    return { i: -1, S: F, f: F.form[j], bar: k, first: n === 0 || k === 0, songStart: n === 0, n };
  }
  const songAt = i => (i < 0 ? FCUR : SONGS[i]);

  function scheduleBar(w, t0) {
    if (w.S.classical) return doomBar(w, t0);
    const S = w.S, T = timing(S), [sec, tune, style, bells, drm, inst] = w.f, fx = w.f[6] || '';
    LV = S.lv || 1; TAPE = S.tape || 0;
    if (w.first) newTunes(S);
    if (w.songStart) { echo.delayTime.setValueAtTime(T.SPB * S.echo, t0); bubbles(t0 + 0.02, 6, (rng() - 0.5) * 0.8, true); }
    marks.push({ t: t0, i: w.i, n: w.n });
    const ch = S.ch[S.sec[sec][w.bar]], C = SOUND[inst || S.comp], L = SOUND[S.lead];
    const hum = () => (rng() - 0.5) * 0.016, sw = s => (s % 2 ? T.E8 * S.swing : 0);
    pad(t0, ch, T.BAR, S.pad);
    // bass
    const full = fx.includes('drop'), len = S.sec[sec].length, left = len - w.bar;
    if (S.bass === 'wob') {
      if (full) WOB[w.bar % 4].forEach(([s, l, r, shp, up]) => wob(t0 + s * T.E8, ch.b + up, l * T.E8 - 0.01, r * S.bpm / 60, shp));
      else bass(t0, ch.b, T.BAR * 0.95);
    } else if (S.bass === 'saw8') {
      if (full) for (let s = 0; s < 8; s++) sawb(t0 + s * T.E8, ch.b + (s % 2 ? 12 : 0), T.E8 * 0.9);
      else bass(t0, ch.b, T.BAR * 0.95);
    } else if (S.bass === '808') {
      if (full) [[0, 0, 5, 0], [6, 0, 3, 0], [11, w.bar % 2 ? 3 : 7, 5, 0]].forEach(([k, up, d], i) => b808(t0 + k * T.S16, ch.b - 12 + up, d * T.S16, i === 2 ? ch.b - 12 : 0));
      else bass(t0, ch.b, T.BAR * 0.95);
    } else if (S.bass === 'felt') {
      // a low felt note only when the chord changes, so two-bar chords ring
      if (w.bar === 0 || S.sec[sec][w.bar - 1] !== S.sec[sec][w.bar]) felt(t0 + 0.01, ch.b - (ch.b > 43 ? 12 : 0), 0.42, T.BAR * 1.6, -0.1, 0);
    } else if (S.bass === 'sub') {
      const prev = w.bar ? S.ch[S.sec[sec][w.bar - 1]].b : 0;
      subb(t0, ch.b - 12, T.SPB * 2.2, prev && prev !== ch.b ? prev - 12 : 0); subb(t0 + T.SPB * 2.5 + T.E8 * S.swing, ch.b - 12, T.SPB * 1.2, 0);
    } else if (S.bass === 'bounce') [[0, 0, 0.9], [3, 12, 0.45], [4, 0, 0.9], [6, 7, 0.75]].forEach(([s, up, d]) => bass(t0 + s * T.E8 + sw(s), ch.b + up, T.SPB * d * 2));
    else if (S.bass === 'pulse') [[0, 0, 1.4], [3, 0, 0.4], [6, 12, 0.9]].forEach(([s, up, d]) => bass(t0 + s * T.E8 + sw(s), ch.b + up, T.SPB * d));
    else bass(t0, ch.b, T.BAR * 0.95);
    // left hand
    const v = ch.v;
    if (style === 'sparse') v.forEach((m, i) => C(t0 + i * 0.045 + hum(), m - 12 * (m > 66), 0.38, T.BAR * 0.9, -0.2));
    else if (style === 'block') {
      v.forEach((m, i) => C(t0 + i * 0.03 + hum(), m, 0.42, T.SPB * 1.6, -0.25));
      v.forEach((m, i) => C(t0 + T.SPB * 2.5 + i * 0.025 + hum(), m, 0.3, T.SPB * 1.3, -0.25));
    } else if (style === 'stab') {
      [[0, 0.42, T.SPB * 1.3], [3, 0.3, T.E8 * 0.9], [6, 0.32, T.SPB * 0.9]].forEach(([s, vel, d]) => v.forEach((m, i) => C(t0 + s * T.E8 + sw(s) + i * 0.012 + hum(), m, vel, d, -0.25)));
    } else if (style === 'felt') {
      // a few chord notes left to ring, never on the same spots two bars running
      const pat = pick([[[0, 0], [1.5, 2], [2.5, 3]], [[0, 1], [2, 3]], [[0, 0], [1, 2], [3, 3]], [[0.5, 1], [2.5, 2], [3.5, 3]]]);
      pat.forEach(([b, k]) => C(t0 + b * T.SPB + hum(), v[k], 0.28 + rng() * 0.1, T.SPB * 2.4, -0.2 + k * 0.12));
    } else if (style === 'drift') {
      // a slow rolled chord, once per chord change
      if (w.bar === 0 || S.sec[sec][w.bar - 1] !== S.sec[sec][w.bar]) v.forEach((m, i) => C(t0 + i * 0.11 + hum(), m, 0.3 - i * 0.02, T.BAR * 1.8, -0.3 + i * 0.2));
    } else if (style === 'arp16') {
      const pat = pick(ARP16);
      pat.forEach((k, s) => C(t0 + s * T.S16 + hum() * 0.4, v[k] + (s >= 8 && rng() < 0.12 ? 12 : 0), s % 4 === 0 ? 0.5 : 0.32, T.S16 * 0.9, -0.35 + k * 0.22));
    } else if (style === 'gate') {
      GATE.forEach((h, s) => { if (h) v.forEach((m, i) => C(t0 + s * T.S16 + i * 0.004, m, s % 4 === 0 ? 0.4 : 0.28, T.S16 * 0.8, -0.3 + i * 0.2)); });
    } else {
      const pat = pick([[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 1, 2, 0, 2], [0, 1, 3, 2, 3, 1, 2, 1]]);
      pat.forEach((k, s) => C(t0 + s * T.E8 + sw(s) + hum(), v[k], s === 0 ? 0.48 : 0.26 + rng() * 0.08, T.E8 * 2.2, -0.3 + k * 0.08));
    }
    // right hand
    if (tune) tunes[tune][w.bar].forEach((m, s) => { if (m) L(t0 + s * T.E8 + sw(s) + hum(), m, 0.5 + rng() * 0.18, T.E8 * (s === 0 && w.bar === 7 ? 6 : 2.6), 0.22, 0.22); });
    // bells, water
    if (bells && w.bar % 2 === 1) bell(t0 + T.SPB * (2 + (rng() < 0.5 ? 0.5 : 1)), pick(v) + 24, 0.8, (rng() - 0.5) * 1.2);
    if (!tune && rng() < 0.6) bell(t0 + T.SPB * 3, pick(v) + 24, 0.6, (rng() - 0.5) * 1.4);
    if (rng() < S.drops) drop(t0 + rng() * T.BAR, (rng() - 0.5) * 1.6);
    if (S.bubbles && rng() < S.bubbles) bubbles(t0 + rng() * T.BAR * 0.6, 3 + Math.floor(rng() * 4), (rng() - 0.5) * 1.4, false);
    drums(t0, S, T, drm || 0, w.bar);
    if (S.tape) tapeBed(t0, T.BAR);
    if (S.crackle) crackle(t0, T.BAR);
    if (S.glitch && drm > 1 && rng() < S.glitch) stutter(t0 + T.SPB * (2 + (rng() < 0.5 ? 1 : 1.5)), pick(v) + 12, 4 + Math.floor(rng() * 4), T.S16 / 2, (rng() - 0.5) * 0.8);
    // builds and drops
    if (fx.includes('rise') && left <= 2) {
      if (left === 2) riser(t0, T.BAR * 2);
      for (let s = 0; s < 16; s += left === 2 ? 2 : 1) snareH(t0 + s * T.S16, 0.25 + 0.6 * ((2 - left) * 16 + s) / 32);
    }
    if (fx.includes('hit') && w.bar === 0) impact(t0);
    // the fault song's extras
    if (S.dread) {
      if (w.bar % 2 === 0) sonar(t0 + T.SPB * 0.5, (rng() - 0.5) * 1.2);
      if (fx.includes('klax') && w.bar % 4 === 2) klaxon(t0 + T.SPB * 1.5);
      if (fx.includes('sting') && w.bar === 0) sting(t0);
      if (rng() < 0.3) bell(t0 + T.SPB * (1 + rng() * 2), pick(v) + 25, 0.5, (rng() - 0.5) * 1.4); // a half step off, on purpose
    }
    return T.BAR;
  }

  // which song you can hear right now (music is queued about a second ahead of the speakers)
  function heard() {
    if (!on || !ctx || !marks.length) return cur;
    const now = ctx.currentTime; let m = marks[0];
    for (const k of marks) if (k.t <= now + 0.05) m = k;
    return m.i;
  }

  function tick() {
    if (!ctx || !on) return;
    // timers stalled (frozen tab, long hang) while the audio clock ran on: skip the missed bars instead of playing them all at once
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + 1.2) {
      if (fault) { nextBar += scheduleBar(whereF(fN), nextBar); fN++; continue; }
      const w = where(barN);
      if (w.songStart && lastSong !== null && lastSong !== w.i) nextBar += GAP;
      lastSong = w.i;
      nextBar += scheduleBar(w, nextBar); barN++;
    }
    const now = ctx.currentTime;
    while (marks.length > 1 && marks[1].t <= now) marks.shift();
    const h = heard();
    if (h >= 0 && h !== cur) { cur = h; store(); }
    if (ui.shown !== songAt(h).name) show();
  }
  // the bar you can hear right now, so the old song can pick up where it left off
  function heardBar() {
    if (!marks.length) return { i: cur, n: barN };
    const now = ctx.currentTime; let m = marks[0];
    for (const k of marks) if (k.t <= now + 0.05) m = k;
    return { i: m.i, n: m.n };
  }

  // ---------- public ----------
  const ui = { btn: null, vol: null, next: null, note: '', shown: '' };
  // a note (sound blocked, didn't start) stays on the button until the next try
  // the button: a glossy speaker with sound waves, or the same speaker with a soft X when muted
  const ICON = '<svg class="spk" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="spkG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".46" stop-color="#c8f2ff"/><stop offset=".54" stop-color="#3fa9ea"/><stop offset="1" stop-color="#8ed9ff"/></linearGradient>' +
    '<linearGradient id="spkM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".46" stop-color="#e4edf3"/><stop offset=".54" stop-color="#9fb4c4"/><stop offset="1" stop-color="#cdd9e2"/></linearGradient></defs>' +
    '<path class="body" d="M2.6 9.2h4.1l5.3-4.4v14.4l-5.3-4.4H2.6z" stroke="#0b3f6e" stroke-width="1.1" stroke-linejoin="round"/>' +
    '<path d="M4 10.1h2.6l4-3.2" fill="none" stroke="#ffffffcc" stroke-width=".9" stroke-linecap="round"/>' +
    '<g class="w" fill="none" stroke-linecap="round"><path d="M15.1 8.7a4.6 4.6 0 0 1 0 6.6M17.9 6.1a8.3 8.3 0 0 1 0 11.8" stroke="#0b3f6e" stroke-width="3.2" stroke-opacity=".55"/>' +
    '<path d="M15.1 8.7a4.6 4.6 0 0 1 0 6.6M17.9 6.1a8.3 8.3 0 0 1 0 11.8" stroke="#a6f4ff" stroke-width="1.7"/></g>' +
    '<g class="x" fill="none" stroke-linecap="round"><path d="M15.4 9.4l5.2 5.2M20.6 9.4l-5.2 5.2" stroke="#0b3f6e" stroke-width="3.4" stroke-opacity=".55"/>' +
    '<path d="M15.4 9.4l5.2 5.2M20.6 9.4l-5.2 5.2" stroke="#ffb3bd" stroke-width="1.9"/></g></svg>';
  function show(note) {
    if (note !== undefined) ui.note = note;
    note = ui.note;
    if (!ui.btn) return;
    const live = on && ctx && ctx.state === 'running', h = heard(), S = songAt(h);
    ui.shown = S.name;
    if (!ui.lab) { ui.btn.innerHTML = ICON + '<span class="mlab"></span>'; ui.lab = ui.btn.querySelector('.mlab'); }
    ui.btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    ui.btn.classList.toggle('muted', muted);
    ui.lab.textContent = live ? S.name : 'Music';
    const song = h < 0 ? `Fault music: ${S.name}. Your song comes back once the alarm is cleared.` : `${S.name}, ${pace(S)} at ${S.bpm} beats a minute.`;
    ui.btn.title = note || (muted ? `Muted.${live ? ' ' + song : ''} Click to unmute.` : live ? `${song} Click to mute. The song keeps going.`
      : on ? 'Starting the sound...' : `The music starts on your first tap or click anywhere. ${N} songs on rotation, chill ones and fast ones, plus ${FAULTS.length} dark ones for when a fault has the line down.`);
    if (ui.vol) ui.vol.hidden = false;
    if (ui.next) {
      ui.next.hidden = false; ui.next.disabled = fault;
      ui.next.title = fault ? 'The next song waits until the fault is cleared' : 'Skip to ' + SONGS[where(nextStart(on && ctx && h >= 0 ? heardBar().n : startOf(cur, barN))).i].name;
    }
  }

  function begin(i, n, top) {
    // start song i (from bar n, or its top) on a fresh bus. top: bar n is the song's first bar
    if (ses) endSession(ses);
    ses = newSession();
    marks = []; lastSong = null; cur = i; barN = n == null ? startOf(i, barN) : n;
    nextBar = ctx.currentTime + 0.12;
    if (n != null && !top) { const S = SONGS[i]; newTunes(S); echo.delayTime.setValueAtTime(timing(S).SPB * S.echo, nextBar); lastSong = i; }
  }
  // the alarm came up: the fault song takes over from its top. back remembers where to return to
  function beginFault() {
    if (ses) endSession(ses);
    ses = newSession();
    marks = []; lastSong = null; fN = 0; pickFault();
    nextBar = ctx.currentTime + 0.12;
  }

  function start() {
    if (blocked) return false;
    ui.note = '';
    try {
      if (!ctx) build();
      const r = ctx.resume && ctx.resume();
      if (r && r.catch) r.catch(() => { blocked = true; stop(); show('Sound is blocked on this page.'); });
    } catch (e) { blocked = true; ctx = null; on = false; show('Sound is blocked on this page, so the music can\'t play here.'); return false; }
    on = true;
    if (fault) { if (!back) back = { i: cur, n: null }; beginFault(); } else begin(cur);
    ramp(1.2);
    tick(); clearInterval(timer); timer = setInterval(tick, 200);
    // the button only shows On once sound is really running; some phones and frames keep it held back
    ctx.onstatechange = () => show();
    clearTimeout(chk); chk = setTimeout(() => { if (on && ctx.state !== 'running') { stop(); show('Sound didn\'t start here. The browser or this page is holding it back. Tap anywhere to try again.'); } }, 1500);
    store(); show();
    return true;
  }

  function stop() {
    const h = heard();
    if (h >= 0) cur = h;
    on = false; clearInterval(timer); timer = null;
    if (ctx && master) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + 0.6);
      if (ses) { endSession(ses); ses = null; }
      setTimeout(() => { if (!on && ctx && ctx.suspend) ctx.suspend().catch(() => {}); }, 700);
      nextBar = 0; marks = [];
    }
    store(); show();
    return false;
  }

  const Music = {
    songs: SONGS.map((S, i) => ({ name: S.name, bpm: S.bpm, secs: Math.round(SPAN[i] * 240 / S.bpm) })),
    plan,
    // round 9: the button mutes and unmutes. The song keeps running underneath, so unmuting picks up mid-song
    toggle() { return Music.mute(!muted); },
    mute(v) { muted = !!v; ui.note = ''; ramp(0.25); store(); show(); return muted; },
    // sound needs a tap, click or key first; bind() calls this on the first one anywhere on the page
    start() { return on ? true : start(); },
    // skip to the next song; when the music is off this just picks which song plays next
    next() {
      if (fault) return songAt(heard()).name;
      const nb = nextStart(on && ctx ? heardBar().n : startOf(cur, barN)), i = where(nb).i;
      if (on && ctx) { begin(i, nb, true); nextBar += 0.13; tick(); } else { cur = i; barN = nb; }
      store(); show();
      return SONGS[i].name;
    },
    setVol(x) {
      vol = Math.min(1, Math.max(0, +x || 0));
      if (muted && vol > 0) muted = false; // moving the slider up while muted turns the sound back on
      ramp(0.15); store(); show();
    },
    get on() { return on; },
    get vol() { return vol; },
    get muted() { return muted; },
    get ctx() { return ctx; },
    get notes() { return notes; },
    get song() { return songAt(heard()).name; },
    get faultSong() { return { name: FCUR.name, bpm: FCUR.bpm }; },
    faultSongs: FAULTS.map(S => ({ name: S.name, bpm: S.bpm, secs: Math.round(S.form.reduce((a, f) => a + S.sec[f[0]].length, 0) * 240 / S.bpm) })),
    get fault() { return fault; },
    // called a few times a second with whether an alarm is up. The fault song starts right away;
    // the old song comes back where it left off once the alarm has stayed clear for a moment.
    alarm(up) {
      if (up) {
        calm = 0;
        if (fault) return;
        fault = true;
        if (on && ctx) { back = heardBar(); if (back.i < 0) back = { i: cur, n: null }; beginFault(); tick(); }
        else back = { i: cur, n: null };
        show();
      } else if (fault) {
        const now = Date.now();
        if (!calm) { calm = now; return; }
        if (now - calm < CALM_MS) return;
        fault = false; calm = 0;
        const b = back || { i: cur, n: null }; back = null;
        if (on && ctx) { begin(b.i, b.n); nextBar += 0.3; tick(); } else cur = b.i;
        show();
      }
    },
    get layers() { let n = 0; sessions.forEach(S => { if (S.srcs.size) n++; }); return n; },
    bind(btn, slider, next) {
      ui.btn = btn; ui.vol = slider; ui.next = next || null;
      if (slider) { slider.value = Math.round(vol * 100); slider.oninput = () => Music.setVol(slider.value / 100); }
      // a press on the speaker before any sound has played means "I want to hear it", so it starts unmuted
      let first = false;
      btn.onclick = () => { if (first) { first = false; if (muted) Music.mute(false); return; } Music.toggle(); };
      if (next) next.onclick = () => Music.next();
      show();
      // the music starts on the first tap, click or key anywhere (browsers allow sound only after one)
      const EV = ['click', 'keydown', 'touchend'];
      const go = e => {
        if (on && ctx && ctx.state === 'running') { EV.forEach(k => document.removeEventListener(k, go, true)); return; }
        if (on || blocked) return;
        first = btn.contains(e.target);
        start();
      };
      EV.forEach(k => document.addEventListener(k, go, true));
    }
  };
  DOG.Music = Music;
})();
