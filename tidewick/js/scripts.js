'use strict';
// Tidewick - game content: save state, story quests, NPC dialogue, interactions, daily requests, shops.

// ---------- state ----------
function newState(slot, name, look) {
  return {
    v: 1, slot: slot || 0, name: name || 'Rory', look: look || 'boy', outfit: null, outfits: [],
    map: 'home', x: 7, y: 5, dir: 'left', ret: null,
    time: 7 * 60 + 30, day: 1, played: 0, steps: 0,
    coins: 50, stamps: 0, bag: {}, journal: { fish: {}, critters: {} },
    flags: {}, hi: {}, requests: [], reqDay: 0, gathered: {}, talked: {}, runOn: false,
  };
}
function migrate(o) {
  const base = newState(o.slot, o.name, o.look);
  const s = Object.assign(base, o);
  s.flags = Object.assign({}, o.flags); s.hi = Object.assign({}, o.hi); s.bag = Object.assign({}, o.bag);
  s.journal = { fish: Object.assign({}, o.journal && o.journal.fish), critters: Object.assign({}, o.journal && o.journal.critters) };
  return s;
}

const has = (id, n = 1) => (S.bag[id] || 0) >= n;
function take(id, n = 1) { S.bag[id] = Math.max(0, (S.bag[id] || 0) - n); if (!S.bag[id]) delete S.bag[id]; }
function fishInBag(zone) { return Object.keys(S.bag).filter(k => k.startsWith('fish_') && S.bag[k] > 0 && (!zone || (FISH.find(f => 'fish_' + f.id === k) || {}).zone === zone)); }
function talkCount(id) { return S.talked[id] || 0; }
function cycle(id, lines) { const n = talkCount(id); return lines[n % lines.length]; }
function addCoins(n) { S.coins = Math.min(99999, S.coins + n); }

// ---------- toasts ----------
function toast(text, col) { G.toast = { text, t: 0, col: col || '#f8f8f0' }; }
function drawToast(g) {
  const t = G.toast; if (!t) return;
  t.t++;
  if (t.t > 170) { G.toast = null; return; }
  const w = Font.width(t.text) + 14, y = t.t < 10 ? -18 + t.t * 2 : t.t > 160 ? 2 - (t.t - 160) * 2 : 2;
  frame(g, W - w - 2, y, w, 18, 'dark');
  Font.draw(g, t.text, W - w + 5, y + 5, t.col, '#000');
}

// ---------- ranks / stamps ----------
const RANKS = [[0, 'Rookie'], [3, 'Runner'], [8, 'Swift Runner'], [15, 'Ace Runner'], [25, 'Tide Legend']];
function rankName() { let r = RANKS[0][1]; for (const [n, name] of RANKS) if (S.stamps >= n) r = name; return r; }
function addStamp(n = 1) {
  const before = rankName();
  S.stamps += n;
  const after = rankName();
  if (after !== before) { Sound.sfx.level(); toast('RANK UP: ' + after.toUpperCase() + '!', '#ffe080'); }
}

// ---------- quest list ----------
function questList() {
  const F = S.flags, Q = [];
  const chimes = F.chimeShell && F.chimeFrost && F.chimeGlass;
  if (!F.metMayor) Q.push({ text: 'Deliver Gran\'s parcel to Mayor Hobb in the Town Hall (purple roof).' });
  else if (!F.bellFixed) {
    if (!chimes) {
      Q.push({ text: F.chimeShell ? 'Shell Chime: found!' : 'Shell Chime: Juniper on the beach is collecting Seabell Shells.', done: F.chimeShell });
      Q.push({ text: F.chimeFrost ? 'Frost Chime: found!' : !F.boots ? 'Frost Chime: the north road is icy. Lena says Ivy knits snow gear...' : 'Frost Chime: something glints in Frostmere\'s frozen pond.', done: F.chimeFrost });
      Q.push({ text: F.chimeGlass ? 'Glass Chime: found!' : !F.boots ? 'Glass Chime: somewhere past Frostmere.' : !has('pick') ? 'Glass Chime: rubble blocks Glimmer Cavern. Hilde the smith has a pick.' : !F.rubble ? 'Glass Chime: break the rubble at the cave mouth.' : 'Glass Chime: reach song 5 on the echo stone in Glimmer Cavern.', done: F.chimeGlass });
    } else Q.push({ text: 'Bring all three chimes to the Tide Bell in the Town Hall!' });
  } else Q.push({ text: 'The Tide Bell rings again! Keep running requests and fill the journal.', done: true });
  if (F.rod && !F.bramFish) Q.push({ text: 'Bram on the pier wants to see a Tidefin from the sea.' });
  if (F.boots && !F.pipBeat) Q.push({ text: 'Beat Pip\'s sled score: 300 points.' });
  for (const r of S.requests) if (r.taken && !r.done) Q.push({ text: 'Request: ' + r.text });
  return Q;
}

// ---------- NPC homes (for requests) ----------
const NPC_HOME = {};
for (const id in MAPS) {
  const m = MAPS[id];
  (m.npcs || []).forEach(n => { if (!n.critter) NPC_HOME[n.id] = { map: id, name: n.name, place: m.indoor ? m.name : m.name, when: n.when }; });
}

// ---------- daily requests ----------
const REQ_FROM = { town: ['wilma', 'juniper', 'fern', 'otto', 'lena', 'nico', 'bram', 'ivy', 'gran', 'pell'], snow: ['pip', 'ines', 'kai', 'mira', 'marta', 'yuki', 'hilde', 'ulla'], cave: ['opal', 'dex', 'luma'] };
function reqPool() {
  const F = S.flags, P = ['town'];
  if (F.boots) P.push('snow');
  if (F.rubble) P.push('cave');
  return P;
}
function genRequest(r) {
  const F = S.flags, areas = reqPool();
  const who = pick(REQ_FROM[pick(areas, r)], r), home = NPC_HOME[who];
  const kinds = ['fetch', 'fetch', 'letter'];
  if (F.rod) kinds.push('fish', 'fish');
  if (F.boots) kinds.push('sled');
  if (F.rubble) kinds.push('echo');
  const k = pick(kinds, r);
  const base = { kind: k, who, whoName: home.name, place: home.place, taken: false, done: false };
  if (k === 'fetch') {
    const items = ['berry', 'shell'];
    if (F.boots) items.push('icicle');
    if (F.rubble) items.push('glowcap', 'ore');
    const it = pick(items, r), n = 2 + Math.floor(r() * 3);
    const why = { berry: 'for a pie', shell: 'for a necklace', icicle: 'to keep drinks cold', glowcap: 'for a night-light', ore: 'for a little statue' }[it];
    return Object.assign(base, { item: it, n, reward: 18 + n * ({ berry: 6, shell: 8, icicle: 10, glowcap: 12, ore: 18 })[it], icon: ITEMS[it].icon, title: n + ' ' + plural(ITEMS[it].name, n), text: home.name + ' (' + home.place + ') needs ' + n + ' ' + plural(ITEMS[it].name, n) + ' ' + why + '.' });
  }
  if (k === 'fish') {
    const zones = ['sea', 'pond'];
    if (F.boots) zones.push('ice');
    if (F.rubble) zones.push('cave');
    const z = pick(zones, r), zn = { sea: 'sea fish', pond: 'pond fish', ice: 'ice fish', cave: 'cave fish' }[z];
    return Object.assign(base, { zone: z, reward: 45 + zones.indexOf(z) * 10, icon: 'fish', iconCol: { sea: '#5a9ad0', pond: '#8a6a4a', ice: '#9ad0f0', cave: '#4ac0d0' }[z], title: 'Any ' + zn, text: home.name + ' (' + home.place + ') is craving a ' + zn + '. Any kind will do!' });
  }
  if (k === 'letter') {
    let to = who; const all = Object.keys(NPC_HOME).filter(id => areas.some(a => REQ_FROM[a].includes(id)) || ['mayor', 'clerk', 'tomas', 'sven', 'bo', 'cass'].includes(id) && (areas.includes('snow') || !['sven', 'bo'].includes(id)));
    while (to === who) to = pick(all, r);
    const th = NPC_HOME[to];
    return Object.assign(base, { to, toName: th.name, reward: 30 + (th.map !== home.map ? 15 : 0), icon: 'letter', title: 'Letter to ' + th.name, text: 'Take ' + home.name + '\'s letter to ' + th.name + ' (' + th.place + ').' });
  }
  if (k === 'sled') { const sc = pick([200, 250, 300, 350], r); return Object.assign(base, { who: 'pip', whoName: 'Pip', place: 'Frostmere', score: sc, reward: 30 + sc / 5, icon: 'snowball', title: 'Sled ' + sc + '+', text: 'Score ' + sc + ' or more on the Frostmere sled run.' }); }
  const rd = pick([4, 5, 6], r);
  return Object.assign(base, { kind: 'echo', who: 'opal', whoName: 'Opal', place: 'Glimmer Cavern', round: rd, reward: 20 + rd * 10, icon: 'gem', title: 'Echo song ' + rd, text: 'Repeat ' + rd + ' crystal songs on the echo stone.' });
}
function refreshRequests() {
  if (S.reqDay === S.day && S.requests.length) return;
  S.reqDay = S.day;
  const r = rng(S.day * 7919 + S.slot * 31 + 17);
  const keep = S.requests.filter(q => q.taken && !q.done);
  S.requests = keep.slice(0, 3);
  let guard = 0;
  while (S.requests.length < 3 && guard++ < 40) {
    const q = genRequest(r);
    // keep the board varied: no two jobs for the same thing (e.g. three berry runs) or from the same person
    if (S.requests.some(o => o.title === q.title || o.who === q.who || (guard < 30 && o.kind === q.kind && o.item === q.item))) continue;
    S.requests.push(q);
  }
  S.bag.letter = S.requests.filter(q => q.kind === 'letter' && q.taken && !q.done).length;
  if (!S.bag.letter) delete S.bag.letter;
}
async function completeRequest(q, msg) {
  q.done = true;
  if (q.kind === 'letter') { take('letter'); }
  Sound.sfx.quest(); Sound.duck(1.4);
  await say(msg || 'Request complete!');
  addCoins(q.reward);
  await say('{name} got ^' + q.reward + ' coins^ and a Runner ^stamp^!');
  addStamp();
}
// called after minigames
async function checkScoreRequests(kind, val) {
  for (const q of S.requests) {
    if (!q.taken || q.done || q.kind !== kind) continue;
    if ((kind === 'sled' && val >= q.score) || (kind === 'echo' && val >= q.round)) await completeRequest(q, 'Request done: ' + q.title + '!');
  }
}
async function useBoard() {
  if (!S.flags.metMayor) { await say('REQUEST BOARD\n"Runners only! Sign up at the Town Hall."'); return; }
  refreshRequests();
  Sound.sfx.open();
  while (true) {
    const scr = UI.push(new BoardScreen());
    const i = await scr.promise;
    if (i < 0) return;
    const q = S.requests[i];
    if (q.done) { await say('Already done. Nice work!'); continue; }
    if (q.taken) { await say('You\'re already on this one.\n' + q.text); continue; }
    if (await yesno('Take this request?\n' + q.text)) {
      q.taken = true; Sound.sfx.select();
      if (q.kind === 'letter') { await getItem('letter', 1, '{name} took'); S.bag.letter = S.requests.filter(o => o.kind === 'letter' && o.taken && !o.done).length; }
      else await say('Request taken! Check QUESTS in the menu.');
    }
  }
}
// story beats that must not be hidden behind a daily request from the same person
// (e.g. Juniper's shell request eating the shells meant for the Shell Chime, or Pip never offering the sled run)
function storyPending(a) {
  const F = S.flags;
  return (a.id === 'juniper' && F.metMayor && !F.chimeShell) || (a.id === 'hilde' && !has('pick')) ||
    (a.id === 'pip' && !F.pipMet) || (a.id === 'ines' && !F.inesBait);
}
// returns true if the talk was a request turn-in
async function requestTalk(a) {
  const story = storyPending(a);
  for (const q of S.requests) {
    if (!q.taken || q.done) continue;
    if (q.kind === 'letter' && q.to === a.id && has('letter')) {
      await say('Oh! A letter from ' + q.whoName + '? For me? Thank you, ' + S.name + '!', a.name);
      await completeRequest(q); return true;
    }
    if (q.who !== a.id || story) continue;
    if (q.kind === 'fetch') {
      if (has(q.item, q.n)) {
        await say('You brought ' + q.n + ' ' + plural(ITEMS[q.item].name, q.n) + '! Perfect.', a.name);
        take(q.item, q.n); await completeRequest(q); return true;
      }
      await say('Did you find my ' + q.n + ' ' + plural(ITEMS[q.item].name, q.n) + '? You have ' + (S.bag[q.item] || 0) + ' in your bag so far!', a.name); return true;
    }
    if (q.kind === 'fish') {
      const f = fishInBag(q.zone);
      if (f.length) {
        const fd = FISH.find(x => 'fish_' + x.id === f[0]);
        await say('Is that a ' + fd.name + '? Yum! I\'ll take it!', a.name);
        take(f[0]); await completeRequest(q); return true;
      }
    }
  }
  return false;
}

// ---------- shops ----------
const SELL = { berry: 4, shell: 7, icicle: 9, glowcap: 11, ore: 20 };
function sellPrice(id) { const it = ITEMS[id]; if (!it || it.key) return 0; if (it.fish) { const f = FISH.find(x => 'fish_' + x.id === id); return Math.round(8 + f.diff * 50); } return SELL[id] || (id === 'cocoa' ? 5 : id === 'bait' ? 4 : 0); }
function outfitItem(name, col, price, desc) {
  return { name, price, desc, owned: () => S.outfits.includes(col), buy: () => { S.outfits.push(col); S.outfit = col; refreshPlayerSprite(); } };
}
function refreshPlayerSprite() { if (G.player) { G.player.def.look = playerLook(); G.player.spr = spritesFor(G.player.def); } }
const STOCK = {
  pell: [
    { name: 'Sweet Bait x3', price: 30, desc: 'Fish bite faster. One is used per cast.', buy: () => { S.bag.bait = (S.bag.bait || 0) + 3; } },
    { name: 'Hot Cocoa', price: 12, desc: 'Warm all the way down. Drink it from the bag.', buy: () => { S.bag.cocoa = (S.bag.cocoa || 0) + 1; } },
    outfitItem('Red Jacket', '#d04848', 100, 'A bright red runner jacket. Wear it right away.'),
    outfitItem('Kelp Jacket', '#3e9a6a', 100, 'Sea-green. Smells faintly of seaweed. In a good way.'),
  ],
  ulla: [
    { name: 'Sweet Bait x3', price: 30, desc: 'Fish bite faster. Works under ice too.', buy: () => { S.bag.bait = (S.bag.bait || 0) + 3; } },
    { name: 'Hot Cocoa', price: 12, desc: 'Marta\'s recipe, bottled. Still warm somehow.', buy: () => { S.bag.cocoa = (S.bag.cocoa || 0) + 1; } },
    outfitItem('Frost Parka', '#e8e8f0', 150, 'Puffy and white. You look like a friendly cloud.'),
    outfitItem('Night Coat', '#2e3a6a', 150, 'Deep blue, for sneaking around after dark.'),
  ],
};
async function shopTalk(a, greet) {
  while (true) {
    const c = await ask(greet, ['BUY', 'SELL', 'QUIT'], a.name);
    if (c === 0) { const s = UI.push(new ShopScreen(STOCK[a.id])); await s.promise; greet = 'Anything else?'; continue; }
    if (c === 1) {
      while (true) {
        const b = UI.push(new BagScreen({ pick: true, pocket: 2 }));
        const id = await b.promise;
        if (!id) break;
        const pr = sellPrice(id);
        if (!pr) { await say('Oh, I couldn\'t take that. That\'s yours!', a.name); continue; }
        const n = S.bag[id];
        const r = await ask(ITEMS[id].name + '? I\'ll pay ' + pr + 'c each.' + (n > 1 ? ' You have ' + n + '.' : ''), n > 1 ? ['SELL 1', 'SELL ALL', 'NO'] : ['SELL', 'NO'], a.name);
        const k = r === 0 ? 1 : (r === 1 && n > 1) ? n : 0;
        if (k) { take(id, k); addCoins(pr * k); Sound.sfx.coin(); await say('Sold! +' + pr * k + ' coins.', a.name); }
      }
      greet = 'Anything else?'; continue;
    }
    await say('Come again!', a.name); return;
  }
}

// ---------- critters ----------
const CRITTER_TALK = {
  cat: ['Mochi purrs and headbutts your shin.', 'Mochi rolls over. It\'s a trap. You know it\'s a trap.', 'Mochi stares at a spot on the wall. There is nothing there.'],
  puddlehop: ['Puddlehop: "Plip!"', 'Puddlehop: "Plip plip."', 'Puddlehop blinks slowly. Very wise. Very damp.'],
  bumbloon: ['Bumbloon bonks gently into your forehead. Bzzzff.', 'Bumbloon hums a little tune.', 'Bumbloon is covered in pollen. So are you now.'],
  snorb: ['Snorb rolls up to your boots and squeaks.', 'Snorb: "Mrrp!" It wants to be patted. You pat it.', 'Snorb rolls away, then rolls back. Showing off.'],
  glimmole: ['Glimmole turns so you can admire its crystal.', 'Glimmole sniffs your pockets for glowcaps.', 'The crystal on Glimmole\'s back flickers happily.'],
};
async function critterTalk(a) {
  const k = a.def.critter;
  a.frozen = true;
  const isNew = !S.journal.critters[k];
  S.journal.critters[k] = true;
  if (k === 'puddlehop') Sound.sfx.ribbit(); else Sound.sfx.squeak();
  await emote(a, '♥', 34);
  await say(cycle(a.id, CRITTER_TALK[k]));
  if (isNew) { Sound.sfx.good(); await say('^' + CRITTERS.find(c => c.id === k).name + '^ was added to the journal!'); }
  a.frozen = false;
}

// ---------- NPC dialogue ----------
const TALK = {
  // ===== home =====
  async gran(a) {
    const F = S.flags;
    if (!F.metMayor) return say(cycle('gran', ['The parcel goes to Mayor Hobb at the Town Hall. Big purple roof, can\'t miss it.', 'Off you go, dear! And don\'t shake the parcel.']), a.name);
    if (F.bellFixed) return say(cycle('gran', ['I heard that bell from my kitchen. I dropped a whole spoon of soup. Worth it.', 'You did good, {name}. Now go see what the board needs today.', 'Rest in your bed whenever you\'re tired, dear. Soup\'s always on.']), a.name);
    if (F.chimeShell && F.chimeFrost && F.chimeGlass) return say('All three chimes! Hurry to the Town Hall, {name}!', a.name);
    return say(cycle('gran', ['Three chimes for the Tide Bell? Your grandad would have loved this. He was always chasing something.', 'Feeling tired? Rest in your bed. The days go quick around here.', 'Ivy next door knits all sorts of snow gear. Just saying.', 'The mountain road gets slippery. Hold onto something. Or someone!']), a.name);
  },
  async ivy(a) {
    const F = S.flags;
    if (!F.boots) {
      if (has('berry', 3)) {
        await say('Are those Tartberries? Three of them! Oh, you angel. Jam emergency solved.', a.name);
        take('berry', 3);
        await say('Here, take these. I knit the lining myself, and I\'ll never go up that mountain. Too cold. Too pointy.', a.name);
        F.boots = true; await getItem('boots');
        await say('Tomas will let you up the north road now. Say hi to the snow for me!', a.name);
        return;
      }
      if (!F.ivyAsk) { F.ivyAsk = true; return says(['Hi {name}! Going up to Frostmere? Not without boots, you\'re not.', 'I have a pair of Snow Boots I\'ll never wear. Trade you? I need 3 Tartberries for jam.', 'The berry bushes are east of the pond, by the flowers. They grow back every morning!'], a.name); }
      return say('3 Tartberries for the Snow Boots! The bushes are by the flowers south-east. You have ' + (S.bag.berry || 0) + '.', a.name);
    }
    return say(cycle('ivy', ['How are the boots? Toasty? Tell me they\'re toasty.', 'I\'m knitting a hat for Mochi. Mochi does not know yet.', 'If you see any flowers up in the snow, tell me. I don\'t believe it\'s possible.']), a.name);
  },
  async pell(a) { return shopTalk(a, cycle('pell', ['Welcome to Tidewick Goods! Need bait? Jackets? I\'ll buy fish too.', 'Hello again! I buy fish, shells, berries, ore... anything but socks.'])); },
  async ulla(a) { return shopTalk(a, cycle('ulla', ['Frostmere Supply! Warm stuff, bait, and I buy whatever you find.', 'Brr, shut the door! Oh it is shut. Welcome!'])); },
  // ===== town hall =====
  async mayor(a) {
    const F = S.flags;
    if (!F.metMayor) {
      if (!has('parcel')) return say('Hmm? Oh, hello.', a.name);
      await say('Ah, the parcel from Maren! Thank you, young Runner.', a.name);
      take('parcel');
      Sound.sfx.open();
      await says(['It\'s new rope for the Tide Bell. Though I\'m afraid rope won\'t help much now...', 'The bell cracked in last winter\'s storm. Without it, there\'s no Tide Festival this year.'], a.name);
      await emote(a, '!', 30);
      await says(['Unless... The old song says: "A shell from the shore, frost from the peak, glass from the deep. Hang three chimes, and the bell will speak."', 'Find those three chimes, {name}, and Tidewick gets its festival back!', 'Oh, and Clerk Ada will sign you up as an official Runner. The request board outside pays coins for odd jobs.'], a.name);
      F.metMayor = true;
      Sound.sfx.quest(); Sound.duck(1.6);
      await say('New quest: ^Find the three chimes!^\n(Check QUESTS in the START menu.)');
      return;
    }
    if (F.bellFixed) return say(cycle('mayor', ['Listen... you can still hear it humming. Marvellous.', 'Our Runner! Tidewick owes you one. Several, actually.', 'Next year, the festival is in your honour. I\'ve decided. I\'m the mayor.']), a.name);
    if (F.chimeShell && F.chimeFrost && F.chimeGlass) return say('You found all three?! Hang them on the bell, quickly!', a.name);
    const n = (F.chimeShell ? 1 : 0) + (F.chimeFrost ? 1 : 0) + (F.chimeGlass ? 1 : 0);
    return say(n ? 'You have ' + n + ' of the chimes already! The town is buzzing.' : 'A shell from the shore, frost from the peak, glass from the deep. Good luck, Runner!', a.name);
  },
  async clerk(a) {
    const F = S.flags;
    if (!F.metMayor) return say('Town Hall is open. Please don\'t touch the bell. It\'s sulking.', a.name);
    if (!F.runner) {
      F.runner = true;
      await says(['The Mayor says you\'re our new Runner! Let me stamp your card... there!', 'Take jobs from the request board by the well. New ones go up every morning.', 'Each job done earns a stamp. Enough stamps and your rank goes up. Very official.'], a.name);
      addStamp(); Sound.sfx.save();
      await say('{name} got the first Runner ^stamp^!');
      return;
    }
    const next = RANKS.find(([n]) => n > S.stamps);
    return say('Rank: ' + rankName() + '. Stamps: ' + S.stamps + '.' + (next ? ' ' + (next[0] - S.stamps) + ' more for ' + next[1] + '!' : ' That\'s the top rank! Wow.'), a.name);
  },
  // ===== town outdoors =====
  async tomas(a) {
    if (!S.flags.boots) return say(cycle('tomas', ['The road north is iced solid. No boots, no Frostmere. Ranger\'s orders.', 'You\'d slide straight back to the beach. I\'ve seen it. Twice. Same guy.']), a.name);
    return say(cycle('tomas', Clock.isNight() ? ['Stars are sharp tonight. Cold coming down off the mountain.', 'Night walks to Frostmere are pretty. Watch the ice.'] : ['Good boots! Frostmere\'s up the road. Hilde the smith is my cousin.', 'Mind the pond up there. Everyone slides on it eventually.']), a.name);
  },
  async bram(a) {
    const F = S.flags;
    if (!F.rod) {
      await says(['Ahoy, {name}! Fishing\'s good today. You ever fished?', 'No? Ha! Here. My spare rod. Don\'t tell my wife it\'s gone.'], a.name);
      F.rod = true; await getItem('rod');
      await says(['Face the water and press A to cast. Wait for the "!" and press A right away.', 'Then hold A to lift the green net, let go to drop it. Keep the fish inside!', 'Bring me a Tidefin from the sea and I\'ll give you something nice.'], a.name);
      return;
    }
    if (!F.bramFish) {
      if (has('fish_tidefin')) {
        await say('A Tidefin! Silver as a spoon. You\'re a natural!', a.name);
        take('fish_tidefin'); F.bramFish = true;
        await getItem('bait', 5);
        addStamp(); await say('Bram stamped your Runner card. "Fisher\'s honour," he says.');
        return;
      }
      return say('Tidefins swim right off this pier. Silver, quick, can\'t miss \'em.', a.name);
    }
    return say(cycle('bram', ['Moonrays only come up at night. Big, slow, beautiful. Hard to land.', 'Sweet Bait makes \'em bite twice as fast. Pell sells it.', 'Biggest fish I ever caught? This one. It\'s my hat. Long story.', 'The pond has different fish than the sea. Mudgills. Grumpy little things.']), a.name);
  },
  async juniper(a) {
    const F = S.flags;
    if (F.chimeShell) return say(cycle('juniper', ['The chime sounds even better in your hands. Like the sea is humming.', 'Shells wash up every morning. I check at sunrise. Every. Single. Day.']), a.name);
    if (!F.metMayor) return say('I collect Seabell Shells! They wash up on the sand by the rocks. Want to see? ...Later, you look busy.', a.name);
    if (has('shell', 3)) {
      await say('Three Seabell Shells! The pink kind! Oh, that\'s exactly what I needed.', a.name);
      take('shell', 3);
      await says(['Wait, you\'re looking for the chimes, right? I\'ve been making one for years from shells like these.', 'It just needed three more. There... listen.'], a.name);
      Sound.sfx.chime();
      F.chimeShell = true; await getItem('chimeShell');
      addStamp();
      return;
    }
    if (!F.junAsk) { F.junAsk = true; return says(['A chime for the Tide Bell? I might be able to make one!', 'But I need 3 more Seabell Shells. They wash up on the beach sand. Look for the sparkly spots!'], a.name); }
    return say('3 Seabell Shells, please! You have ' + (S.bag.shell || 0) + '. They wash up again every morning.', a.name);
  },
  async nico(a) {
    return say(cycle('nico', S.flags.bellFixed ? ['The bell went BONNNNG and my teeth buzzed! Do it again!', 'When I grow up I\'m going to be a Runner too. A faster one. No offence.'] : ['Race you to the pier! ...Okay walking is also fine.', 'Hold B to run! I figured that out myself.', 'Puddlehop said "plip" at me. I said "plip" back. We\'re friends now.', 'I bet the Prism Koi is a myth. ...Unless you catch one. Then it\'s real.']), a.name);
  },
  async wilma(a) {
    return say(cycle('wilma', S.flags.bellFixed ? ['That bell. I cried a little. Don\'t you tell a soul.', 'Sixty years I\'ve lived here and that\'s the best it\'s ever sounded.'] : ['When I was your age, the Tide Bell rang every summer. You could hear it in three towns.', 'My knees say snow is coming. My knees are very rarely wrong.', 'The well? Bottomless, they say. I dropped a button in once. Still waiting.']), a.name);
  },
  async fern(a) {
    return say(cycle('fern', ['These flowers close up at night. Smart flowers.', 'Berry bushes grow back overnight. Nature is amazing. Also a little suspicious.', 'Bumbloon loves the yellow ones. Don\'t tell the pink ones.']), a.name);
  },
  async otto(a) {
    return say(cycle('otto', ['Wind\'s from the north. Means snow up top, sun down here.', 'Sailed past the cliffs once at night. Saw a ray glowing under the moon. Swear it.', 'Sand gets in everything. EVERYTHING. I found sand in a sandwich. ...Fair, I guess.']), a.name);
  },
  async lena(a) {
    return say(cycle('lena', S.flags.boots ? ['Ivy gave you her boots! She\'ll be so happy someone uses them.', 'Mochi visits my house every evening at six. Dinner time. Coincidence, surely.'] : ['Ivy has been knitting snow gear all winter. Boots, hats... she never goes anywhere cold!', 'You want to go up the mountain? Ask Ivy. She\'s in the blue house next to mine.']), a.name);
  },
  async cass(a) {
    return say(cycle('cass', ['Shh. I\'m counting stars. ...And now I lost count. Hi.', 'Moonrays swim near the pier at night. Bring bait and patience.', 'Up in Frostmere the Aurora Char only bites after dark too. Night fish are the best fish.']), a.name);
  },
  // ===== Frostmere =====
  async pip(a) {
    const F = S.flags;
    if (!F.pipMet) { F.pipMet = true; await says(['Whoa, a new face! You\'re from the beach town? Do you sled?', 'That\'s my sled. My grandma was champion seven times. My best is 300!'], a.name); }
    const go = await yesno(F.pipBeat ? 'Wanna do another run? Best score: ' + (S.hi.sled || 0) + '.' : 'Beat 300 and I\'ll give you my grandma\'s prize money! Wanna try?', a.name);
    if (!go) return say('Okay! The hill\'s always here.', a.name);
    return sledRun(a);
  },
  async bo(a) { return say(cycle('bo', ['Snowball fight? ...Okay, after lunch.', 'Snorb rolled into my snowman again. Third time today.', 'Pip thinks he\'s the best at sledding. He IS. But don\'t tell him.']), a.name); },
  async ines(a) {
    if (!S.flags.inesBait) { S.flags.inesBait = true; await say('You fish? Here, have some of my Sweet Bait. The ice fish are fussy.', a.name); await getItem('bait', 3); return; }
    return say(cycle('ines', ['Face a hole in the ice and press A. Frostfins love a cold morning.', 'The Aurora Char only bites at night. It glows green and purple. I\'ve caught one. Once.', 'Hilde\'s always hungry. Bring her a fish and she\'ll owe you.']), a.name);
  },
  async kai(a) {
    if (S.flags.chimeFrost) return say(cycle('kai', ['You got it out! I\'ve been staring at that chest for weeks.', 'The ice is fun once you know the trick. I go round and round.']), a.name);
    return say(cycle('kai', ['A chest froze into the pond in the storm. Something inside it rings when the wind blows.', 'On ice you slide until you hit something. Rocks are your friends.', 'Walk in from the gap at the bottom. If you get stuck, just slide back to it.']), a.name);
  },
  async mira(a) { return say(cycle('mira', ['Marta at the lodge makes the best cocoa. Free if you look cold enough.', 'The cave up north glows at night. Well, it glows all the time. You just notice it at night.', 'Snow makes everything quiet. I like it. Shh.']), a.name); },
  async sven(a) {
    if (!S.flags.rubble) return say(cycle('sven', ['Storm brought rocks down over the cave mouth. Hilde\'s got a pick that\'d shift them.', 'Glimmer Cavern is up past the lamps. Pretty inside. Pretty dark too.']), a.name);
    return say(cycle('sven', ['You cleared the cave! Good arm on you.', 'Dex says there\'s Starore in the cave walls. Gold flecks. Worth a coin or two.']), a.name);
  },
  async marta(a) {
    if (S.flags.cocoaDay !== S.day) {
      S.flags.cocoaDay = S.day;
      await say(cycle('marta', ['Look at you, frozen pink! Here, cocoa\'s on the house.', 'Back again? Good. Cocoa for the Runner!']), a.name);
      await getItem('cocoa'); return;
    }
    return say(cycle('marta', ['Beds upstairs - well, in the corner - are free for Runners. Rest any time.', 'One cocoa a day. Doctor\'s orders. I\'m not a doctor.', 'Pip\'s grandma used to live here. Seven trophies! She mostly used them as doorstops.']), a.name);
  },
  async yuki(a) { return say(cycle('yuki', ['I came up here to paint the snow. Turns out snow is very hard to paint. It\'s all white!', 'Frostmere at dusk is purple. Did you know snow can be purple?', 'I\'m painting Snorb next. Snorb won\'t sit still. Snorb rolls.']), a.name); },
  async hilde(a) {
    const F = S.flags;
    if (!has('pick')) {
      if (!F.hildeAsk) { F.hildeAsk = true; await says(['A Runner from Tidewick? Bah. Everyone wants something from Hilde.', 'My pick? To clear the cave? Maybe. I\'ve been hammering all day and I\'m starving.', 'Bring me a fish. Any fish. Then we\'ll talk.'], a.name); if (!F.rod) await say('(You need a fishing rod. Bram on Tidewick pier might have one.)'); return; }
      const f = fishInBag();
      if (f.length) {
        const fd = FISH.find(x => 'fish_' + x.id === f[0]);
        await say('Is that a ' + fd.name + '? Hand it over! ...Mmm. Fine. A deal\'s a deal.', a.name);
        take(f[0]);
        await getItem('pick');
        return says(['Swing it at that rubble by the cave and stand back. It\'ll also chip Starore out of the cave walls.', 'And tell Tomas he still owes me a fish. He knows.'], a.name);
      }
      return say('No fish, no pick. The ice holes are right there. Go on.', a.name);
    }
    return say(cycle('hilde', ['How\'s my pick? Don\'t answer. It\'s perfect.', 'Chimes for the bell, eh? Old song. Never believed it. Maybe I do now.', 'Forge is hot. Too hot. Perfect.']), a.name);
  },
  // ===== Glimmer Cavern =====
  async opal(a) {
    const F = S.flags;
    if (F.chimeGlass) return say(cycle('opal', ['Hear that? The crystals are still humming your song.', 'I\'ll write about you in my notebook. "Kid. Good ears. Very sneezy." Sorry, it\'s dusty.']), a.name);
    if (!F.opalMet) { F.opalMet = true; return says(['A visitor! Mind the crystals, they\'re older than the mountain.', 'You want glass from the deep? Then listen. The crystals sing in four voices - sky, rose, dusk and sun.', 'Repeat their song on the echo stone - that big rock up there. Reach the fifth song and they\'ll give you something.'], a.name); }
    return say('The echo stone is just north of here. Listen to the crystals, then press the same arrows. Song five, {name}!', a.name);
  },
  async dex(a) {
    return say(cycle('dex', has('pick') ? ['That\'s Hilde\'s pick! Chip the ore rocks - the lumpy ones with gold flecks.', 'Starore sells well in town. Pell can\'t get enough.', 'Glowcaps grow back every day. Glimmoles eat them. Everyone\'s happy.'] : ['Starore everywhere and I lost my pick. Typical.', 'Glowcaps! Pick \'em, they grow back.']), a.name);
  },
  async luma(a) { return say(cycle('luma', ['The Prism Koi lives in this lake. I\'ve seen it twice. It only bites for patient people.', 'Glowgills light up when they\'re scared. So, always.', 'Crystal Shrimp. You can see what it had for lunch. It was a smaller shrimp.']), a.name); },
};

async function talkTo(a) {
  const p = G.player;
  await until(() => !a.moving);
  if (a.def.critter) { faceTo(a, p); await critterTalk(a); S.talked[a.id] = talkCount(a.id) + 1; return; }
  faceTo(a, p);
  a.frozen = true;
  try {
    if (await requestTalk(a)) return;
    const fn = TALK[a.id];
    if (fn) await fn(a);
    else await say('Hello there!', a.name);
  } finally {
    S.talked[a.id] = talkCount(a.id) + 1;
    a.frozen = false;
    if (a.def.dir) a.timer = 120;
  }
}

// ---------- minigame wrappers ----------
async function sledRun(a) {
  while (true) {
    const r = await playMinigame(SledRun);
    await checkScoreRequests('sled', r.score);
    if (r.score >= 300 && !S.flags.pipBeat) {
      S.flags.pipBeat = true;
      await says(['WHAT?! ' + r.score + '?! You beat my record!', 'Grandma would be proud. Of you! Here, her prize money. Fair\'s fair.'], 'Pip');
      addCoins(150); Sound.sfx.coin(); await say('{name} got ^150 coins^!'); addStamp();
    } else if (r.score > 0) {
      const c = Math.floor(r.score / 25);
      if (c > 0) { addCoins(c); await say('Pip tossed you ' + c + ' coins. "Not bad!"'); }
    }
    if (!r.again) return;
  }
}
async function echoGame() {
  while (true) {
    const r = await playMinigame(CrystalEcho);
    await checkScoreRequests('echo', r.score);
    if (r.score >= 5 && !S.flags.chimeGlass) {
      Sound.sfx.crystal(); Shake.add(2, 30);
      sparkle(G.player.px + 8, G.player.py - 6, '#a0f0ff', 18);
      await say('The crystals all ring at once... A slender glass shard slides free from the echo stone!');
      S.flags.chimeGlass = true; await getItem('chimeGlass'); addStamp();
      return;
    }
    if (r.score > 0) { const c = r.score * 4; addCoins(c); await say('A few coins were tucked by the stone: +' + c + '.'); }
    if (!r.again) return;
  }
}

// ---------- tile interactions ----------
const FURN_TEXT = {
  K: ['Books and odds and ends.', 'A neat row of books. One is upside down.'], j: ['Jars of preserves. Plum, berry, and one labelled "DO NOT".'],
  u: ['A sturdy crate. It says FRAGILE on every side.'], p: ['A happy little plant.'], t: ['The radio crackles.'],
  Y: ['The fire crackles and pops. Toasty.'], k: ['Something smells good on the stove.'], D: ['A well-loved table.'], e: ['A stool.'],
  C: ['The counter is polished to a shine.'], A: ['A heavy anvil, warm to the touch.'],
};
async function useTile(c, x, y) {
  const m = G.map, F = S.flags, key = x + ',' + y;
  if (c === null) return;
  const sg = m.def.signs && m.def.signs[key];
  if (sg && !(m.indoor && c === 'B')) { Sound.sfx.blip(); return say(sg); }
  // fishing
  if (c === '~' || c === 'O') {
    if (!has('rod')) return say(c === 'O' ? 'A hole in the ice. Fish are swimming below!' : 'The water is clear. Fish dart about. If only you had a rod...');
    const zone = c === 'O' ? 'ice' : (m.def.fishZone ? m.def.fishZone(x, y) : 'sea');
    if (!F.fishTip) { F.fishTip = true; await say('Cast the line? Wait for "!" then press A. Hold A to lift the net.'); }
    return goFish(zone, x, y);
  }
  // gather spots
  if (GATHER[c] && !m.indoor) {
    const gd = GATHER[c];
    if (gatherState({ x, y }) === 'empty') return say({ B: 'Picked clean. It\'ll grow back by morning.', k: 'Just sand now. More shells wash up each morning.', y: 'Only a stub left. It\'ll freeze back overnight.', u: 'Just a little stump. It\'ll regrow by tomorrow.', o: 'Nothing left but dust. More gold will show tomorrow.' }[c]);
    if (gd.needs && !has(gd.needs)) return say('Hard rock with golden flecks. A pick could chip it out.');
    if (c === 'o') { Sound.sfx.thud(); Shake.add(1, 8); puff(x * T + 8, y * T + 10, 6); await wait(12); }
    else if (c === 'B') Sound.sfx.rustle();
    S.gathered[m.id + ':' + x + ',' + y] = S.day;
    const n = gd.n[0] + Math.floor(Math.random() * (gd.n[1] - gd.n[0] + 1));
    sparkle(x * T + 8, y * T + 4, '#ffffff', 6);
    return getItem(gd.item, n, '{name} ' + gd.verb);
  }
  if (m.indoor) {
    if (c === 'B') {
      if (m.id === 'ivy') return say('That\'s Ivy\'s bed. Very neat. Better not.');
      return restFlow();
    }
    if (c === 'G') return bellFlow();
    if (c === 'K' && m.id === 'home') return wardrobe();
    if (c === 't') return say('The radio crackles: "' + (Clock.isNight() ? '...clear night, stars over the bay, frost up in Frostmere...' : S.day % 3 === 0 ? '...snow showers in Frostmere, sunshine on the coast...' : '...fair skies over Tidewick, fresh shells on the beach...') + '"');
    const ft = FURN_TEXT[c]; if (ft) return say(ft[(x + y) % ft.length]);
    return;
  }
  switch (c) {
    case 'q': return useBoard();
    case 'x': return say('A wooden sign. The words have worn away.');
    case 'M': return say(x < 10 ? 'The Post House mailbox. It\'s stuffed with letters for Gran.' : 'Ivy\'s mailbox. A seed catalogue pokes out.');
    case 'w': return say(cycle('well', ['A deep old well. You hear a faint "plip" from far below.', 'You call down the well. It calls back. Rude.']));
    case 'n': return say(cycle('snowman', ['A snowman with a carrot nose and two pebble eyes.', 'This snowman has a tiny scarf. Someone loves this snowman.']));
    case 'l': return useSled();
    case 'r': return say(m.th === 'cave' ? 'A cold, damp boulder.' : 'A big rock. It\'s not going anywhere.');
    case 'b': return say('A round little bush.');
    case 'L': return say(m.th === 'cave' ? 'A crystal on a pole. It glows softly blue.' : 'A street lamp. It lights up when it gets dark.');
    case 'c': Sound.sfx.crystal(); return say('The crystal chimes softly when you touch it.');
    case 'P': return say('A pool of glowing water. Tiny lights swirl under the surface.');
    case 'e': return useEcho();
    case 'C': return useChest(x, y);
    case 'Z': return useRubble();
    case 'T': return;
    case 'F': return say('A sturdy fence.');
  }
}
async function useSled() {
  if (!S.flags.pipMet) return say('A wooden sled with red runners. Whose is it?');
  const go = await yesno('Take Pip\'s sled down the hill?');
  if (go) return sledRun(npc('pip'));
}
async function useEcho() {
  if (!S.flags.opalMet && !S.flags.chimeGlass) return say('A smooth, round stone. It hums when you get close.');
  if (await yesno('Touch the echo stone and listen?')) return echoGame();
}
async function useChest() {
  if (S.flags.iceChest) return say('The chest is empty.');
  Sound.sfx.open();
  await wait(20);
  S.flags.iceChest = true; S.flags.chimeFrost = true;
  await say('The frozen lid cracks open...');
  await getItem('chimeFrost');
  addStamp();
}
async function useRubble() {
  if (S.flags.rubble) return;
  if (!has('pick')) return say('A pile of rubble blocks the cave. Too heavy to move by hand.');
  if (!await yesno('Rubble blocks the cave. Use Hilde\'s pick?')) return;
  for (let i = 0; i < 3; i++) { Sound.sfx.thud(); Shake.add(2, 10); puff(14 * T + 8, 4 * T + 8, 8); await wait(18); }
  S.flags.rubble = true;
  Sound.sfx.open();
  await say('The rubble crumbled away! The path to ^Glimmer Cavern^ is open.');
}
async function wardrobe() {
  const cols = [null].concat(S.outfits), names = { null: 'Usual Jacket', '#d04848': 'Red Jacket', '#3e9a6a': 'Kelp Jacket', '#e8e8f0': 'Frost Parka', '#2e3a6a': 'Night Coat' };
  if (cols.length < 2) return say('Your shelf. Books, a seashell, and space for new clothes. Shops sell jackets!');
  const r = await ask('Change clothes?', cols.map(c => names[c]).concat(['CANCEL']));
  if (r < 0 || r >= cols.length) return;
  S.outfit = cols[r]; refreshPlayerSprite(); Sound.sfx.select();
  await say('{name} changed into the ' + names[cols[r]] + '.');
}

// ---------- rest ----------
async function restFlow() {
  const night = Clock.isNight() || Clock.hour() >= 17;
  const r = await ask('A cozy bed. Rest?', night ? ['SLEEP TILL MORNING', 'NOT NOW'] : ['NAP TILL EVENING', 'SLEEP TILL MORNING', 'NOT NOW']);
  const choice = night ? (r === 0 ? 'morning' : null) : r === 0 ? 'evening' : r === 1 ? 'morning' : null;
  if (!choice) return;
  G.holdMusic = true; Sound.play(null);
  await fadeOut(30);
  const mins = S.time % 1440;
  if (choice === 'morning') Clock.tick((mins < 7 * 60 ? 7 * 60 - mins : 1440 - mins + 7 * 60));
  else Clock.tick(Math.max(0, 18 * 60 - mins));
  await wait(40);
  Sound.sfx.chime();
  G.holdMusic = false;
  await fadeIn(30);
  await say(choice === 'morning' ? 'Good morning! Day ' + S.day + '. The board will have new requests.' : 'You woke up as the sun was setting.');
}

// ---------- the Tide Bell ----------
async function bellFlow() {
  const F = S.flags;
  if (F.bellFixed) { G.bellSwing = 1; Sound.sfx.chime(); await say('The Tide Bell hums softly, three chimes swaying under it.'); G.bellSwing = 0; return; }
  if (!(F.chimeShell && F.chimeFrost && F.chimeGlass)) return say('The Tide Bell. A long crack runs down one side.' + (F.metMayor ? ' Three hooks hang empty beneath it.' : ''));
  if (!await yesno('Hang the three chimes on the Tide Bell?')) return;
  G.holdMusic = true; Sound.play(null);
  for (const id of ['chimeShell', 'chimeFrost', 'chimeGlass']) { Sound.sfx.chime(); await wait(26); }
  await say('The shell, the frost and the glass all start ringing on their own...');
  G.bellSwing = 1; Shake.add(3, 60);
  const t = Sound.now();
  ['C4', 'G4', 'C5', 'E5', 'G5', 'C6'].forEach((n, i) => Sound.tone('tri', n, t + i * 0.18, 1.6, 0.18, null, { decay: 0.4, sustain: 0.3, vib: 0.006 }));
  await wait(110);
  F.bellFixed = true;
  for (const id of ['chimeShell', 'chimeFrost', 'chimeGlass']) take(id); // they hang on the bell now
  await say('BONNNNNG! The crack seals over with a line of light!');
  G.bellSwing = 0;
  const may = npc('mayor');
  if (may) { await emote(may, '!', 30); await say('It... it rings! {name}, you did it! Everyone - THE FESTIVAL IS ON!', 'Mayor Hobb'); }
  await festival();
}
async function festival() {
  await fadeOut(30);
  const mins = S.time % 1440;
  if (mins < 20 * 60) Clock.tick(20 * 60 + 30 - mins);
  S.ret = null;
  loadMap('town');
  const p = G.player; p.x = p.tx = 14; p.y = p.ty = 9; p.dir = 'down'; p.moving = false;
  updateCam();
  G.holdMusic = true; Sound.play('title');
  G.fireworks = { t: 0, list: [] };
  await fadeIn(40);
  await wait(90);
  await says(['That night, the whole town came out to the square.', 'Fireworks burst over the bay, and the Tide Bell rang out across the water.'], null);
  await say('Thank you, {name}. Every Runner gets paid - and you\'ve earned the biggest reward Tidewick has!', 'Mayor Hobb');
  addCoins(300); Sound.sfx.coin(); await say('{name} got ^300 coins^!');
  addStamp(3);
  await wait(60);
  await say('~ The Tide Festival is back! ~\nThanks for playing. Tidewick keeps going: new requests every day, fish to catch, records to beat.');
  G.fireworks.t = 99999 - 120; // let the show wind down
  G.holdMusic = false;
}

// ---------- fireworks (festival) ----------
function updateFireworks() {
  const F = G.fireworks; if (!F) return;
  F.t++;
  if (F.t < 99999 - 120 && F.t % 34 === 0) F.list.push({ x: 40 + Math.random() * 160, y: 170, vy: -2.6 - Math.random() * 0.8, fuse: 34 + Math.random() * 18, col: pick(['#ff7080', '#80e0ff', '#ffe070', '#a0ff90', '#f0a0ff']), p: null });
  for (let i = F.list.length - 1; i >= 0; i--) {
    const f = F.list[i];
    if (!f.p) {
      f.y += f.vy; f.vy += 0.03; f.fuse--;
      if (f.fuse <= 0) { f.p = []; for (let j = 0; j < 36; j++) { const a = j / 36 * 6.283, v = 1 + Math.random() * 0.8; f.p.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 50 + Math.random() * 20 }); } Sound.sfx.puff(); Sound.sfx.shoot(); }
    } else {
      let alive = 0;
      for (const q of f.p) { if (q.life <= 0) continue; q.x += q.vx; q.y += q.vy; q.vx *= 0.97; q.vy = q.vy * 0.97 + 0.025; q.life--; alive++; }
      if (!alive) F.list.splice(i, 1);
    }
  }
  if (F.t > 99999 && !F.list.length) G.fireworks = null;
}
function drawFireworks(g) {
  const F = G.fireworks; if (!F) return;
  g.globalCompositeOperation = 'lighter';
  for (const f of F.list) {
    if (!f.p) { g.fillStyle = '#fff0c0'; g.fillRect(Math.round(f.x), Math.round(f.y), 1, 3); continue; }
    for (const q of f.p) {
      if (q.life <= 0) continue;
      g.globalAlpha = Math.min(1, q.life / 30); g.fillStyle = q.life > 55 ? '#ffffff' : f.col;
      g.fillRect(Math.round(q.x), Math.round(q.y), q.life > 40 ? 2 : 1, q.life > 40 ? 2 : 1);
    }
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

// ---------- world hooks (called by world.js) ----------
function interact() {
  const p = G.player, m = G.map;
  const [fx, fy] = facing();
  let a = actorAt(fx, fy, p);
  if (!a && m.indoor && m.at(fx, fy) === 'C') { const [dx, dy] = DIRS[p.dir]; a = actorAt(fx + dx, fy + dy, p); }
  if (a) { runScript(() => talkTo(a)); return; }
  const c = m.at(fx, fy);
  if (c === null) return;
  runScript(() => useTile(c, fx, fy));
}
function onStep(x, y) {
  const m = G.map;
  if (m.id === 'town' && y <= 1 && !S.flags.boots) {
    runScript(async () => {
      const t = npc('tomas');
      if (t) { faceTo(t, G.player); await emote(t, '!', 26); }
      await say('Whoa there! That road is solid ice. You\'ll need proper snow boots.', 'Tomas');
      await walk(G.player, 'down');
      G.player.dir = 'down';
    });
  }
}
function onEnterMap(id) {
  const F = S.flags;
  if (id === 'snow' && !F.seenSnow) { F.seenSnow = true; runScript(() => say('Snow crunches under your new boots. So this is Frostmere!')); }
  if (id === 'cave' && !F.seenCave) { F.seenCave = true; runScript(() => say('It\'s cool and quiet. Crystals glow in every colour along the walls.')); }
}
function onNewDay() {
  // gather spots and requests refresh lazily (gathered[] compares to S.day; board regenerates when opened)
  if (G.map && !G.minigame) toast('DAY ' + S.day, '#ffe080');
}
function onCatch(fish, size) { /* journal handled in goFish; hook kept for future events */ }
