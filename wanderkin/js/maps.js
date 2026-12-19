'use strict';
// Wanderkin - maps, creatures, dialogue.
const MAPROWS = {
  village: [
    'TTTTTTTTTTTT==TTTTTTTTTTTT',
    'TTTkTTTTTTT.==.TTTTTTTTkTT',
    'TT..,.......==.......,..TT',
    'T..HHHHHffff==..HHHHHH..TT',
    'T..HHHHHf**f==..HHHHHH...T',
    'T,.HHHHHf*.f==..HHHHHH..,T',
    'T..HHHHHf.*f==..HHHHHH...T',
    'T....=..f.ff==....=......T',
    'T,...=...,..==....=...,..T',
    'T.========================',
    'T.========================',
    'T.....==.WW.L......L.....T',
    'T.....==.WW.....HHHHH....T',
    'T.~~~.==........HHHHH..,.T',
    'T~~~~.==........HHHHH....T',
    'T~~~~.==..*....,HHHHH....T',
    'T.~~..==..........=......T',
    'T.....=============......T',
    'TT..k.==.......,.....k.TTT',
    'TTTTTT==TTTTTTTTTTTTTTTTTT',
  ],
  meadow: [
    'TTTTTTTTTTTTTTTTTTTT==TTTTTTTT',
    'TTT,....TTTTkTTTTTTk==kTTTTTTT',
    'TT..~~~~~..,........==....,.TT',
    'TT.~~~~~~~...;;;....==.;;;...T',
    'T..~~~~~~~~..;;;;...==..;;;..T',
    'T..~~~~~~~...,;;....==...;...T',
    'T,..~~~~~.......*...==.......T',
    'T.......,....r......==...*...T',
    'T..*................==.......T',
    '======================..,....T',
    '======================......kT',
    'T.....,......;;;;;;;;;;.....TT',
    'T..r.......;;;;;;;;;;;;;....TT',
    'T.....*...;;;;;;;;;;;;;;;...TT',
    'T.........;;;;;;;;;;;;;;,...TT',
    'TT.....,....;;;;;;;;;;;.....TT',
    'TTT..k.......;;;;;;......kTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  ],
  forest: [
    'TTTTTTTTTTTTTTTTTTTTTT',
    'TTTT...TTTTTTTT.m..TTT',
    'TTT.....TTTTTT.m.m..TT',
    'TTT..,...TTTT..m.m..TT',
    'TTTT..==...T....m...TT',
    'TTTTT..========..TTTTT',
    'TTTTTT....==..m.TTTTTT',
    'TTTTT.....==.....TTTTT',
    'TTTTT.m...==...m..TTTT',
    'TTTTTT....==....TTTTTT',
    'TTTTTTT...==...TTTTTTT',
    'TTTTTT....==....TTTTTT',
    'TTTTT..,..==..,..TTTTT',
    'TTTT..m...==.....mTTTT',
    'TTTT......==......TTTT',
    'TTTTT..m..==...,.TTTTT',
    'TTTTTT....==....TTTTTT',
    'TTTTTTT...==..m.TTTTTT',
    'TTTTTTk...==...kTTTTTT',
    'TTTTTTT...==...TTTTTTT',
    'TTTTTTTT..==..TTTTTTTT',
    'TTTTTTTTTT==TTTTTTTTTT',
  ],
  shore: [
    'TTTTTT==TTTTTTTTTTTTTTTTTTTT',
    'TTk..,==.,.kTTTTTTTTk.,...TT',
    'T....s==s..,.ssss..sss...kTT',
    'Tssssss==ssssssssssssssssssT',
    'Tsssssss=sssssssrsssssssrssT',
    'Tsrsssss==ssssssssssssrrsssT',
    'Tssssssss=sssssssssssssssssT',
    'Tssssssss==sssssssssssssssrT',
    'Tssrssssss=ssssssssssssssssT',
    'Tsssssssss=sssss~~sssssssssT',
    '~~~~~~~~~~B~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~B~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~B~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  ],
  hill: [
    'TTTTTTTTTTTTTTTTTT',
    'TTTk..,....,..kTTT',
    'TT.*...........*TT',
    'TT...,......,...TT',
    'T*..............*T',
    'T..,....==....,..T',
    'T.......==.......T',
    'T.L.....==.....L.T',
    'T..*....==....*..T',
    'TT......==......TT',
    'TTk..,..==..,..kTT',
    'TTTT....==....TTTT',
    'TTTTTk..==..kTTTTT',
    'TTTTTTTT==TTTTTTTT',
  ],
  home: [
    '##########',
    '##########',
    '#________#',
    '#________#',
    '#___RR___#',
    '#___RR___#',
    '#________#',
    '####d#####',
  ],
};

// ---------- the Wanderkin ----------
const KIN = {
  pebbit: {
    name: 'Pebbit', where: 'Granny\'s garden', voice: { w: 'tri', oct: 12 },
    desc: 'Pretends to be a rock. Is not a rock. Likes compliments, sitting still, and being sat near.',
    quote: '"I was only pretending. Mostly."',
    intro: ['A rock. A very round rock.', '...With a leaf on it. And it\'s breathing.'],
    choices: [
      ['Compliment the rock', 30, 'You tell it that it is a truly excellent rock. The rock goes pink. Rocks don\'t usually do that.'],
      ['Knock on it', 0, 'Knock knock. "Ow," says the rock. Then, quickly: "I mean... rock noises."'],
      ['Sit beside it', 20, 'You sit next to the rock. It scoots, very slightly, closer.'],
    ],
    songLine: 'Pebbit starts humming a low, pebbly tune. Hum along!',
    win: ['Pebbit gives up pretending. "Okay, FINE. I\'m not a rock. I\'m Pebbit."', 'Pebbit wants to come with you!'],
    lose: 'Pebbit freezes. Very convincingly rock-like. Maybe try again?',
    song: { bpm: 88, lanes: 2, bass: ['C3', 'C3', 'F3', 'C3', 'F3', 'C3'],
      mel: 'C4 . E4 . G4 . . . | E4 . C4 . . . . . | C4 . E4 . G4 . A4 . | G4 . . . . . . . | F4 . A4 . G4 . E4 . | C4 . . . . . . .' },
  },
  mossbun: {
    name: 'Mossbun', where: 'Clover Meadow', voice: { w: 'p12', oct: 0 },
    desc: 'A shy moss rabbit. Grows tiny flowers when happy. Likes quiet, clover, and slow walkers.',
    quote: '"...hi." (that\'s a lot, for Mossbun)',
    intro: ['Something small and mossy is trembling in the grass.'],
    choices: [
      ['Wait quietly', 30, 'You crouch and wait. A nose peeks out. Then two ears. Then... more ears? No. Still two.'],
      ['Wave hello', 15, 'You wave. Mossbun waves an ear back, uncertainly.'],
      ['Say HI! really loudly', 0, '"HI!!" Mossbun becomes about forty percent flatter.'],
    ],
    songLine: 'Mossbun drums a soft little rhythm with its feet.',
    win: ['A tiny pink flower pops open on Mossbun\'s ear.', 'Mossbun wants to come with you!'],
    lose: 'Mossbun hides its face in its paws. It\'s still listening, though. Try again?',
    song: { bpm: 100, lanes: 4, bass: ['G2', 'C3', 'G2', 'C3', 'C3', 'G2'],
      mel: 'G4 . B4 . D5 . B4 . | C5 . . . A4 . . . | G4 . B4 . D5 . G5 . | E5 . . . D5 . . . | C5 . B4 . A4 . B4 . | G4 . . . . . . .' },
  },
  ploppet: {
    name: 'Ploppet', where: 'the meadow pond', voice: { w: 'p50', oct: 0, vib: 0.02 },
    desc: 'A frog with its own personal raincloud. A star in its own mind (and now yours). Likes applause, drizzle, and bowing.',
    quote: '"Every pond is a stage, darling."',
    intro: ['A frog on a lily pad, under its very own raincloud.', 'It sighs. Dramatically. In your direction.'],
    choices: [
      ['Applaud', 30, 'You clap. Ploppet gasps, clutches its chest, and takes FOUR bows. The cloud rains a little harder, with joy.'],
      ['Ask about the weather', 15, '"The weather," Ploppet says, gazing up at its cloud, "is ME."'],
      ['Offer an umbrella', 0, 'Ploppet looks deeply hurt. The cloud is not a problem. The cloud is a lifestyle.'],
    ],
    songLine: 'Ploppet clears its throat. This is clearly a big number.',
    win: ['Ploppet takes a final bow. "You, darling, have RHYTHM."', 'Ploppet wants to come with you! (It insists on going first. It goes last.)'],
    lose: '"From the top," Ploppet sighs. "Again. With feeling."',
    song: { bpm: 108, lanes: 4, bass: ['F2', 'C3', 'F2', 'C3', 'F2', 'C3', 'Bb2', 'F2'],
      mel: 'F4 . A4 C5 . A4 . F4 | G4 . . Bb4 . . A4 . | C5 . C5 . D5 C5 . A4 | G4 . . . . . . . | F4 A4 . C5 . F5 . . | E5 . D5 . C5 . . . | Bb4 . A4 . G4 . E4 . | F4 . . . . . . .' },
  },
  lumoth: {
    name: 'Lumoth', where: 'Whisperwood', voice: { w: 'sine', oct: 12 },
    desc: 'A sleepy moth that glows. Shines brighter when content. Likes whispers, naps, and lamps (respectfully).',
    quote: '"mm. five more minutes. then I\'ll glow."',
    intro: ['A big fluffy moth, glowing softly.', 'It is mostly asleep on a mushroom.'],
    choices: [
      ['Whisper hello', 30, '"...hello," you whisper. Lumoth\'s antennae brighten one at a time, like someone finding the light switch.'],
      ['Hum a lullaby', 15, 'You hum. Lumoth hums too. Then snores. Then hums again.'],
      ['Poke it', 0, 'Boop. Lumoth wakes up, sees you, and falls back asleep out of pure politeness.'],
    ],
    songLine: 'Lumoth sways, half-dreaming, humming a slow glowing song.',
    win: ['Lumoth glows warm and bright, and drifts up onto your shoulder... then decides walking behind you is less effort.', 'Lumoth wants to come with you! The dark woods look a lot less dark now.'],
    lose: 'Lumoth dozes off mid-note. It looks peaceful. Try again?',
    song: { bpm: 80, lanes: 4, bass: ['A2', 'F2', 'G2', 'A2', 'C3', 'G2', 'F2', 'A2'],
      mel: 'A4 . . . C5 . E5 . | D5 . . . C5 . . . | B4 . . . G4 . B4 . | A4 . . . . . . . | E5 . . . D5 . C5 . | B4 . . . A4 . G4 . | A4 . . . E4 . . . | A4 . . . . . . .' },
  },
  kettlecrab: {
    name: 'Kettlecrab', where: 'Pebble Shore', voice: { w: 'p25', oct: 0 },
    desc: 'Lives in a teapot. Grumpy until tea o\'clock. Likes mint, warm things, and being left alone (with you).',
    quote: '"Fine. You can stay. Don\'t touch the lid."',
    intro: ['A crab wearing a teapot.', 'It is not happy about this. Or anything.'],
    choices: [
      ['Offer the mint', 35, 'You hold out the mint. Kettlecrab tucks it under its lid. A tiny whistle. Steam. The grumpiest face you have ever seen... softens.'],
      ['Compliment the teapot', 15, '"It\'s not a teapot," Kettlecrab snaps. "It\'s a HOME." It polishes it a bit, though.'],
      ['Ask for a cup of tea', 0, 'Kettlecrab stares at you for a long, long time.'],
    ],
    songLine: 'Kettlecrab\'s lid starts to rattle in rhythm. Keep up!',
    win: ['Kettlecrab whistles, very quietly, like a kettle that is trying not to look pleased.', 'Kettlecrab wants to come with you! (It says it doesn\'t. It\'s already walking.)'],
    lose: '"Hmph. Sloppy," says Kettlecrab. But it doesn\'t leave. Try again?',
    song: { bpm: 120, lanes: 4, bass: ['D3', 'D3', 'G2', 'A2', 'D3', 'G2', 'A2', 'D3'],
      mel: 'D4 F#4 A4 . D5 . A4 . | B4 . A4 . F#4 . . . | G4 A4 B4 . D5 . B4 . | A4 . . . . . . . | D5 . C#5 . B4 . A4 . | G4 . F#4 . E4 . . . | F#4 A4 . D5 . A4 . E4 | D4 . . . . . . .' },
  },
};
const KIN_ORDER = ['pebbit', 'mossbun', 'ploppet', 'lumoth', 'kettlecrab'];
const FINALE = { bpm: 96, lanes: 4, bass: ['F2', 'C3', 'Bb2', 'C3', 'F2', 'Bb2', 'C3', 'F2', 'F2', 'C3', 'Bb2', 'C3'],
  mel: 'A4 . C5 . F5 . E5 D5 | C5 . . . A4 . G4 . | F4 . G4 A4 Bb4 . A4 G4 | A4 . . . . . . . | A4 . C5 . F5 . G5 A5 | G5 . F5 . D5 . C5 . | Bb4 . A4 . G4 . E4 . | F4 . . . . . . . | C5 . . . A4 . F4 . | G4 . . . A4 . C5 . | D5 . . . C5 . A4 . | C5 . . . F5 . . .' };

const ITEMS = {
  button: { name: 'Lucky Button', desc: 'Granny says it\'s lucky. It is a button.' },
  mint: { name: 'Mint Sprig', desc: 'Wild mint from deep in Whisperwood. Smells like Granny\'s kitchen.' },
};

// ---------- hints ----------
function nextHint() {
  if (!G.friends.includes('pebbit')) return 'The rock in my garden is a terrible actor. Go and say hello to it.';
  if (!G.friends.includes('mossbun')) return 'Tilly says she saw a moss ball with ears in Clover Meadow, east of here. Walk softly, dear.';
  if (!G.friends.includes('ploppet')) return 'Someone\'s been singing very loudly at the meadow pond. That\'ll be a Wanderkin. Or Bram in the bath.';
  if (!G.friends.includes('lumoth')) return 'Whisperwood is north. Something glows in there at night. Lovely, but sleepy.';
  if (!G.friends.includes('kettlecrab')) return G.items.includes('mint') ? 'Kettlecrab is down at Pebble Shore. Bring it that mint, you clever thing.' : 'Kettlecrab on Pebble Shore is grumpy without its mint. Wild mint grows deep in Whisperwood.';
  return 'All five! Off you go to Bramble Hill, through the gate in the meadow.';
}

// ---------- maps ----------
const MAPS = {
  village: {
    name: 'Hearthmoor', theme: 'village', music: 'village',
    objects: [
      { t: 'house', x: 3, y: 3, w: 5, roof: 'roofR', door: 2, windows: [0, 3], chimney: 4, warp: { to: 'home', tx: 4, ty: 6, dir: 'up' } },
      { t: 'house', x: 16, y: 3, w: 6, roof: 'roofB', door: 2, windows: [0, 4], chimney: 5, sign: true, locked: 'The door says CLOSED FOR THE EVENING SONG. Underneath, smaller: "Bram is outside. Bram is always outside."' },
      { t: 'house', x: 16, y: 12, w: 5, roof: 'roofG', door: 2, windows: [0, 3], chimney: 0, locked: 'A note on the door: GONE PLAYING. DON\'T WAIT UP. - TILLY (age 8 and 3/4)' },
      { t: 'well', x: 9, y: 11, w: 2, h: 2, text: 'You peer into the well. A tiny echo peers back. "hello... hello..."' },
      { t: 'sign', x: 14, y: 2, text: 'NORTH: Whisperwood.\nIt gets very dark in the deep part. Bring a friend who glows.' },
      { t: 'sign', x: 24, y: 8, text: 'EAST: Clover Meadow, and the gate to Bramble Hill.' },
      { t: 'sign', x: 8, y: 18, text: 'SOUTH: Pebble Shore. Mind the crab.' },
      { t: 'sign', x: 2, y: 7, text: 'Oda & Pip\'s house.\nKnock loudly. Oda pretends she can\'t hear.' },
    ],
    npcs: [
      { id: 'bram', spr: 'bram', x: 20, y: 7, dir: 'down', name: 'Bram', when: () => !G.flags.gateOpen, talk: talkBram },
      { id: 'tilly', spr: 'tilly', x: 11, y: 14, dir: 'down', name: 'Tilly', wander: [9, 13, 14, 16], when: () => !G.flags.gateOpen, talk: talkTilly },
      { id: 'hen1', spr: 'hen', x: 22, y: 14, dir: 'left', name: 'Hen', wander: [21, 13, 24, 16], talk: talkHen },
      { id: 'hen2', spr: 'hen', x: 23, y: 16, dir: 'right', name: 'Hen', wander: [21, 14, 24, 16], talk: talkHen },
    ],
    warps: [
      { x: 12, y: 0, w: 2, h: 1, to: 'forest', tx: 10, ty: 20, dir: 'up' },
      { x: 25, y: 9, w: 1, h: 2, to: 'meadow', tx: 1, ty: 9, dir: 'right' },
      { x: 6, y: 19, w: 2, h: 1, to: 'shore', tx: 6, ty: 1, dir: 'down' },
    ],
  },
  home: {
    name: 'Home', theme: 'home', music: 'village', indoor: true,
    objects: [
      { t: 'furn', k: 'bed', x: 1, y: 2, w: 1, h: 2, text: 'Your bed. Still warm. Very tempting. But no, today is a big day.' },
      { t: 'furn', k: 'hearth', x: 4, y: 0, w: 2, h: 2, fire: true, text: 'The fire crackles. Granny\'s kettle is on, as always.' },
      { t: 'furn', k: 'shelf', x: 7, y: 0, w: 2, h: 2, text: 'Granny\'s books: "Wanderkin and You", "Knitting for Rocks", and "Eleven Soups".' },
      { t: 'furn', k: 'window', x: 2, y: 1, w: 1, h: 1, dy: 1, text: 'Through the window: blue sky, and a hen staring right back at you.' },
      { t: 'furn', k: 'table', x: 6, y: 4, w: 2, h: 1, dy: -4, text: 'A note by the teapot: "EAT YOUR TOAST." You eat the toast. It\'s good toast.' },
      { t: 'furn', k: 'plant', x: 8, y: 6, w: 1, h: 1, dy: -8, text: 'A fern. Granny named it Gerald.' },
    ],
    npcs: [
      { id: 'granny', spr: 'granny', x: 5, y: 3, dir: 'down', name: 'Granny Oda', when: () => !G.flags.gateOpen, talk: talkGranny },
    ],
    warps: [{ x: 4, y: 7, w: 1, h: 1, to: 'village', tx: 5, ty: 7, dir: 'down' }],
  },
  meadow: {
    name: 'Clover Meadow', theme: 'meadow', music: 'meadow',
    objects: [
      { t: 'gate', x: 20, y: 1, w: 2, h: 1 },
      { t: 'lily', x: 10, y: 4 },
      { t: 'easel', x: 26, y: 7, text: 'Juni\'s painting: a green smear, a blue smear, and what might be a cow. There are no cows here.' },
      { t: 'sign', x: 18, y: 8, text: 'BRAMBLE HILL. The gate opens for the Evening Song.' },
    ],
    npcs: [
      { id: 'fen', spr: 'fen', x: 22, y: 2, dir: 'left', name: 'Warden Fen', when: () => !G.flags.gateOpen, talk: talkFen },
      { id: 'juni', spr: 'juni', x: 25, y: 7, dir: 'right', name: 'Juni', when: () => !G.flags.gateOpen, talk: talkJuni },
    ],
    warps: [
      { x: 0, y: 9, w: 1, h: 2, to: 'village', tx: 24, ty: 9, dir: 'left' },
      { x: 20, y: 0, w: 2, h: 1, to: 'hill', tx: 8, ty: 12, dir: 'up' },
    ],
  },
  forest: {
    name: 'Whisperwood', theme: 'forest', music: 'forest', dark: true, deepRow: 10,
    objects: [
      { t: 'mint', x: 4, y: 2 },
      { t: 'stump', x: 15, y: 8, text: 'An old stump. Someone has carved "L + M" in it. Lumoth and Moll? Lumoth and Mossbun? It\'s a mystery.' },
    ],
    npcs: [
      { id: 'reggie', spr: 'snail', x: 17, y: 3, dir: 'left', name: 'Sir Reginald', when: () => !G.flags.done, talk: talkReggie },
    ],
    warps: [{ x: 10, y: 21, w: 2, h: 1, to: 'village', tx: 12, ty: 1, dir: 'down' }],
  },
  shore: {
    name: 'Pebble Shore', theme: 'shore', music: 'shore',
    objects: [
      { t: 'bottle', x: 4, y: 7, text: 'A message in a bottle! It says: "Having a lovely time at sea. Wish you were here. - The Bottle."' },
    ],
    npcs: [
      { id: 'moll', spr: 'moll', x: 10, y: 12, dir: 'down', name: 'Moll', when: () => !G.flags.gateOpen, talk: talkMoll },
    ],
    warps: [{ x: 6, y: 0, w: 2, h: 1, to: 'village', tx: 6, ty: 18, dir: 'up' }],
  },
  hill: {
    name: 'Bramble Hill', theme: 'hill', music: 'hill', dusk: true,
    objects: [
      { t: 'ltree', x: 7, y: 3, w: 3, h: 2 },
    ],
    npcs: [
      { id: 'h_granny', spr: 'granny', x: 5, y: 6, dir: 'right', name: 'Granny Oda', talk: talkHillGranny },
      { id: 'h_bram', spr: 'bram', x: 12, y: 6, dir: 'left', name: 'Bram', talk: talkHillBram },
      { id: 'h_tilly', spr: 'tilly', x: 11, y: 8, dir: 'left', name: 'Tilly', talk: talkHillTilly },
      { id: 'h_moll', spr: 'moll', x: 4, y: 8, dir: 'right', name: 'Moll', talk: talkHillMoll },
      { id: 'h_juni', spr: 'juni', x: 13, y: 8, dir: 'left', name: 'Juni', talk: talkHillJuni },
      { id: 'h_fen', spr: 'fen', x: 6, y: 9, dir: 'up', name: 'Warden Fen', talk: talkHillFen },
      { id: 'h_reggie', spr: 'snail', x: 10, y: 11, dir: 'up', name: 'Sir Reginald', when: () => G.flags.done, talk: talkHillReggie },
    ],
    warps: [{ x: 8, y: 13, w: 2, h: 1, to: 'meadow', tx: 20, ty: 1, dir: 'down' }],
  },
};
// wanderkin placements (before befriending)
const KIN_SPOTS = {
  pebbit: { map: 'village', x: 10, y: 5 },
  mossbun: { map: 'meadow', x: 16, y: 12, spots: [[16, 12], [21, 14], [13, 15]] },
  ploppet: { map: 'meadow', x: 10, y: 4 },
  lumoth: { map: 'forest', x: 13, y: 13 },
  kettlecrab: { map: 'shore', x: 23, y: 6 },
};

// ---------- dialogue ----------
async function talkGranny() {
  const n = G.friends.length;
  if (n === 0) await say('Granny Oda', 'Still here? The rock in my garden won\'t befriend itself, love.', 'Well. It might. But it\'s been trying for years.');
  else if (n < 5) await say('Granny Oda', `${n} of five already! Your grandad took a whole week, you know. Don't tell him I said that.`, nextHint());
  else await say('Granny Oda', 'All five! Oh, look at them. Off to Bramble Hill with you, through the meadow gate.', 'I\'ll be there before you. I know a shortcut. (I don\'t. I\'m just fast.)');
}
async function talkBram() {
  if (G.friends.length >= 5) return say('Bram', 'Five Wanderkin in a row! Like a little parade. Go on, the hill\'s waiting.');
  if (!G.flags.bram1) { G.flags.bram1 = 1; return say('Bram', 'Shop\'s closed for the Evening Song. I\'m just standing here to look important.', 'Is it working? Don\'t answer that.'); }
  if (!G.friends.includes('kettlecrab')) return say('Bram', 'Heading to the shore? Kettlecrab\'s in a mood. The storm blew its mint clean out to sea.', 'Wild mint grows deep in Whisperwood. Dark in there, mind.');
  return say('Bram', 'You got Kettlecrab to come along? I\'ve been trying for eleven years. It bit my hat.');
}
async function talkTilly() {
  if (G.friends.includes('mossbun')) return say('Tilly', 'You found the moss ball?! ...Okay, but I was LETTING it win.');
  if (!G.flags.tilly1) { G.flags.tilly1 = 1; return say('Tilly', 'Pip! I\'m playing hide and seek with a Wanderkin! It\'s winning.', 'It\'s a moss ball with ears, in the tall grass in Clover Meadow. But every time you RUN, it hides.', 'So I\'ve been running. A lot. It\'s not working.'); }
  return say('Tilly', 'Moss ball. Ears. Tall grass. Don\'t run! Don\'t hold the run button! ...What\'s a run button?');
}
async function talkHen() {
  const l = ['Bawk.', 'The hen regards you with the confidence of something that has never once been wrong.', 'Bawk? ...Bawk.'];
  G.flags.hen = (G.flags.hen || 0) + 1;
  return say('Hen', l[G.flags.hen % l.length]);
}
async function talkJuni() {
  if (G.friends.length >= 2) return say('Juni', 'Oh! Can your friends hold still for a portrait? No? ...I\'ll paint them as a happy blur. Very modern.');
  return say('Juni', 'I\'m painting the meadow. It keeps moving. Rude.', 'The pond\'s been VERY loud today. Someone over there thinks they\'re an opera.');
}
async function talkMoll() {
  if (G.friends.includes('kettlecrab')) return say('Moll', 'Kettlecrab\'s with you? Look at that, it\'s nearly smiling. Nearly.');
  return say('Moll', 'Caught nothing all morning. Well, one boot. Nice boot, actually.', 'That crab with the teapot used to share its tea with me. Since the storm, nothing but grumbling. Lost its mint, poor thing.');
}
async function talkReggie() {
  if (!G.flags.reggie1) { G.flags.reggie1 = 1; return say('Sir Reginald', 'Ah. A visitor. I am Sir Reginald.', 'I set out for the Evening Song on Bramble Hill some time ago.', 'Last year, to be precise. I shall arrive presently.'); }
  return say('Sir Reginald', 'Do go on ahead. Save me a seat. I shall be along in... oh... a while.');
}
async function talkFen() {
  const n = G.friends.length;
  if (n < 5) {
    if (!G.flags.fen1) { G.flags.fen1 = 1; await say('Warden Fen', 'Evening, Pip. This is the gate to Bramble Hill.', 'It\'s an old gate, and a stubborn one. It only opens when five Wanderkin sing together.'); }
    return say('Warden Fen', `You've got ${n} with you. ${n ? 'Lovely voices. ' : ''}Bring all five and we'll open it.`);
  }
  return openGate();
}
async function talkHillGranny() {
  if (G.flags.done) return say('Granny Oda', 'Look at that light. Every year I think I\'ll get used to it, and every year I don\'t.', 'Proud of you, love. Now, who wants soup? I made eleven.');
  return say('Granny Oda', 'Go on, love. Stand under the tree.');
}
async function talkHillBram() { return say('Bram', G.flags.done ? 'Shop opens tomorrow. Tea\'s on me. Kettlecrab\'s, technically.' : 'Right on time. Up you go.'); }
async function talkHillTilly() { return say('Tilly', G.flags.done ? 'Next year I\'m befriending ALL of them. And a cow. Juni says there\'s a cow.' : 'PARADE! You made a PARADE!'); }
async function talkHillMoll() { return say('Moll', G.flags.done ? 'Best seat in the valley. Better than the boot, even.' : 'Wouldn\'t miss it. Not even for fish.'); }
async function talkHillJuni() { return say('Juni', G.flags.done ? 'I\'m painting the tree. It\'s not moving! Finally, a polite subject.' : 'Quick, everyone look natural.'); }
async function talkHillFen() { return say('Warden Fen', G.flags.done ? 'Five voices, and the tree remembers. Good work, Pip.' : 'Under the tree, Pip. They\'re waiting for you.'); }
async function talkHillReggie() { return say('Sir Reginald', 'I have arrived! Splendid. Same time next year, then. I shall set off at once.'); }
