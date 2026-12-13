// SECOND CAST — data tables. Everything named here was invented for this game:
// the waters, the fish, the contracts and the shop stock are all original.

export const WATERS = [
  { id: 'button',  name: 'Button Pond',     sub: 'the pond that remembers first', sky: '#8fe3ff', deep: '#0b7f9e', shallow: '#35c4d8', sand: '#f2d492', unlock: 0,    mood: 'calm' },
  { id: 'coral',   name: 'Coral Steps',     sub: 'terraces of pink stone',        sky: '#a5ecff', deep: '#0a6e8c', shallow: '#2fb7c9', sand: '#ffd9a0', unlock: 0,    mood: 'bright' },
  { id: 'reed',    name: 'Reed Choir',      sub: 'reeds hum when elders pass',    sky: '#b8f0d8', deep: '#0d7a6e', shallow: '#3cc39a', sand: '#e8d89a', unlock: 120,  mood: 'breezy' },
  { id: 'kiln',    name: 'Kiln Lake',       sub: 'warm water, hotter tempers',    sky: '#ffe3a3', deep: '#146b8a', shallow: '#3aa6b8', sand: '#f7c873', unlock: 300,  mood: 'warm' },
  { id: 'mirror',  name: 'Mirror Quarry',   sub: 'you see the fish see you',      sky: '#cfe8ff', deep: '#14507e', shallow: '#4a90c4', sand: '#cfd8dc', unlock: 550,  mood: 'still' },
  { id: 'orchard', name: 'Sunken Orchard',  sub: 'apple trees, fully drowned',    sky: '#d8f7c8', deep: '#0e6e5e', shallow: '#46b08a', sand: '#e6cf9a', unlock: 900,  mood: 'sweet' },
  { id: 'bell',    name: 'Bellwater Deep',  sub: 'a church bell under the silt',  sky: '#b9d4f5', deep: '#0c3f6e', shallow: '#2e6ea6', sand: '#b8c4c8', unlock: 1400, mood: 'solemn' },
  { id: 'last',    name: 'The Last Cast',   sub: 'where every released fish goes',sky: '#ffe9c9', deep: '#083a5e', shallow: '#1f7a9e', sand: '#f2d492', unlock: 2200, mood: 'legendary' },
];

// rarity: 0 common, 1 uncommon, 2 rare, 3 legendary. kg = typical adult weight.
// value = coins per kg when kept. fight = pull strength 1..10. home = water index.
const S = (name, body, belly, fin, rarity, kg, value, fight, home, trait) =>
  ({ name, body, belly, fin, rarity, kg, value, fight, home, trait });

export const SPECIES = [
  S('Button Minnow',   '#ffd166', '#fff3d6', '#f4845f', 0, 0.2, 6,  1, 0, 'schooling'),
  S('Pond Postman',    '#7fd1f0', '#e8f7ff', '#2e86ab', 0, 0.5, 7,  2, 0, 'steady'),
  S('Socks the Carp',  '#f2a65a', '#ffe8cc', '#c96f2e', 0, 1.8, 8,  3, 0, 'stubborn'),
  S('Teacup Perch',    '#a8dadc', '#f1faee', '#457b9d', 0, 0.4, 9,  2, 0, 'nibbler'),
  S('Mud Librarian',   '#9c7a54', '#e6d3b3', '#6f4e2e', 1, 2.6, 11, 4, 0, 'bottom-hugger'),
  S('Coral Kite',      '#ff8fa3', '#ffe5ec', '#e0526e', 0, 0.7, 12, 3, 1, 'glider'),
  S('Step Dancer',     '#ffb703', '#fff0c2', '#fb8500', 0, 0.9, 12, 3, 1, 'zigzag'),
  S('Pink Accountant', '#f7a8b8', '#ffeef2', '#c94f6d', 1, 1.4, 16, 4, 1, 'counts your casts'),
  S('Terrace Trout',   '#6ec6b8', '#e0f5f0', '#2a7f6f', 1, 2.2, 18, 5, 1, 'leaper'),
  S('Old Staircase',   '#5e8c7b', '#d8e8dc', '#35594a', 2, 6.5, 26, 7, 1, 'ancient'),
  S('Reed Violinist',  '#95d5b2', '#eafaf1', '#40916c', 0, 0.6, 13, 3, 2, 'sings at dusk'),
  S('Choir Bass',      '#74c69d', '#e6f4ea', '#1b4332', 1, 3.1, 19, 5, 2, 'deep note'),
  S('Windsock Eel',    '#b7e4c7', '#f2fbf5', '#52b788', 1, 1.9, 21, 6, 2, 'slippery'),
  S('Marsh Metronome', '#d8f3dc', '#ffffff', '#2d6a4f', 2, 1.1, 34, 5, 2, 'perfect timing'),
  S('Kiln Koi',        '#ff6b35', '#ffe8d6', '#c73e1d', 1, 2.8, 24, 6, 3, 'hot-tempered'),
  S('Ember Catfish',   '#8d5a3b', '#e8cdb0', '#5c3a21', 1, 4.4, 22, 7, 3, 'whiskered'),
  S('Glaze Pike',      '#e9c46a', '#fdf3d8', '#b0892e', 2, 5.2, 38, 8, 3, 'ambusher'),
  S('The Potter',      '#c1666b', '#f3d9d7', '#7d3c41', 2, 7.8, 44, 8, 3, 'shapes the mud'),
  S('Mirror Smelt',    '#cfe8ff', '#ffffff', '#7fb2d9', 0, 0.3, 15, 2, 4, 'reflective'),
  S('Quarry Ghost',    '#a9c6de', '#eef6fc', '#5b84a8', 2, 3.6, 48, 7, 4, 'vanishes'),
  S('Cut Stone Bass',  '#6d8ea0', '#dce8ee', '#3e5c6e', 1, 3.9, 27, 6, 4, 'armoured'),
  S('Echo Trout',      '#8ecae6', '#eaf6fd', '#219ebc', 2, 2.4, 52, 7, 4, 'answers itself'),
  S('Orchard Applejack','#e76f51', '#fdeadd', '#b5442a', 1, 1.6, 29, 5, 5, 'smells of cider'),
  S('Cider Eel',       '#f4a261', '#fff0e0', '#cc6b2f', 1, 2.1, 31, 6, 5, 'wobbly'),
  S('Blossom Carp',    '#ffb7c5', '#fff0f3', '#e56b8c', 2, 4.8, 55, 6, 5, 'petal-finned'),
  S('The Orchardist',  '#7a9e43', '#e9f2d8', '#4a6525', 3, 11.0, 90, 9, 5, 'prunes the trees'),
  S('Bell Minnow',     '#d9c98a', '#faf3da', '#a68d3f', 1, 0.4, 33, 3, 6, 'rings faintly'),
  S('Silt Cantor',     '#7d8ca3', '#e2e8f2', '#46536b', 2, 5.6, 61, 8, 6, 'sings the depth'),
  S('Drowned Verger',  '#54677d', '#d5dde8', '#2e3d52', 2, 8.9, 70, 9, 6, 'keeps the bell'),
  S('Mother Bell',     '#c9a227', '#f7ecc8', '#8a6d12', 3, 16.0, 130, 10, 6, 'one toll per catch'),
  S('Second Minnow',   '#ffe29a', '#fffaf0', '#e0a83e', 1, 0.5, 40, 4, 7, 'always returns'),
  S('Scarred Pilgrim', '#9fb8c8', '#eef4f8', '#5e7d94', 2, 6.8, 84, 9, 7, 'carries old hooks'),
  S('The Ledger Fish', '#3ec6b8', '#dcfaf5', '#147d72', 3, 9.4, 150, 9, 7, 'knows what you released'),
  S('Grandmother Current','#4a90c4', '#dceefb', '#1f5c8c', 3, 21.0, 180, 10, 7, 'the lake itself'),
  S('Puddle King',     '#ffd93d', '#fff6d6', '#e0a81c', 2, 1.2, 66, 5, 0, 'rules a puddle'),
  S('Umbrella Ray',    '#6a8eae', '#e2edf5', '#3d5a76', 2, 7.2, 58, 8, 2, 'opens when it rains'),
];

export const RARITY_NAMES = ['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY'];
export const RARITY_COLORS = ['#bfe3ea', '#7ee2a8', '#ffd166', '#ff8fa3'];

// kind drives the progress check in game.js. reward in coins.
const C = (title, text, kind, target, reward) => ({ title, text, kind, target, reward });

export const CONTRACTS = [
  C('Meet Again', 'Re-catch a fish you released', 'recatch', 1, 90),
  C('Old Friend', 'Re-catch an elder of 5 kg or more', 'recatch_big', 1, 180),
  C('Catch and Release', 'Release 4 fish in one day', 'release_day', 4, 70),
  C('Full Creel', 'Keep 6 fish in one day', 'keep_day', 6, 80),
  C('Heavy Hands', 'Land a fish over 6 kg', 'weight', 6, 110),
  C('The Big Ledger', 'Land a fish over 10 kg', 'weight', 10, 220),
  C('Perfect Hands', 'Hook 3 fish with PERFECT timing', 'perfect', 3, 90),
  C('Combo Cast', 'Reach a combo of x5', 'combo', 5, 100),
  C('Day Worth', 'Earn 250 coins in one day', 'earn_day', 250, 120),
  C('Rich Day', 'Earn 600 coins in one day', 'earn_day', 600, 260),
  C('Journal Keeper', 'Record 12 species in the journal', 'species', 12, 100),
  C('Half the Lake', 'Record 18 species in the journal', 'species', 18, 200),
  C('Whole Lake', 'Record all 36 species', 'species', 36, 600),
  C('Rare Air', 'Land 2 rare-or-better fish', 'rare', 2, 140),
  C('Legend', 'Land a legendary fish', 'legendary', 1, 300),
  C('Second Casts', 'Release 10 fish in total', 'release_total', 10, 120),
  C('A Lake of Elders', 'Have 6 released fish alive at once', 'elders_alive', 6, 160),
  C('Scar Reader', 'Re-catch a fish with 2 scars', 'recatch_scars', 2, 240),
  C('Traveller', 'Catch fish in 3 different waters', 'waters', 3, 110),
  C('Every Shore', 'Catch fish in all 8 waters', 'waters', 8, 400),
  C('No Snaps', 'Land 8 fish without snapping a line', 'no_snap', 8, 130),
  C('Patient', 'Wait out 5 nibbles before hooking', 'nibbles', 5, 80),
  C('Leap Reader', 'Land a fish that jumped 3 times', 'jumps', 3, 150),
  C('The Last Cast', 'Release a legendary, then meet it again', 'legend_return', 1, 800),
];

const U = (id, name, text, cost, max) => ({ id, name, text, cost, max });

export const UPGRADES = [
  U('rod',   'Willow Rod',      'Reel power +18% per level',        60, 5),
  U('line',  'Braided Line',    'Line strength +22% per level',     55, 5),
  U('lure',  'Button Lure',     'Rarer fish bite more often',       80, 5),
  U('boots', 'Dry Boots',       '+2 casts every day',               90, 3),
  U('net',   'Soft Net',        'Released fish grow 25% faster',    70, 3),
  U('book',  'Oilcloth Journal','Journal species pay +10% kept',    65, 3),
  U('hat',   'Lucky Hat',       'PERFECT hook window widens',       75, 3),
  U('boat',  'Punt Boat',       'Unlocks waters for half price',   200, 1),
  U('bell',  'Brass Bell',      'Elders return one day sooner',    150, 2),
  U('scale', 'Honest Scale',    'Kept fish sell for +12%',         110, 3),
  U('tea',   'Thermos of Tea',  'Combo no longer breaks on a snap', 130, 1),
  U('name',  'Name Ribbon',     'Named elders are worth double',   180, 1),
];

export const ELDER_NAMES = [
  'Old Button', 'Captain Socks', 'Mrs. Ledger', 'The Postman', 'Grandpa Current',
  'Little Bell', 'Sir Nibbles', 'Auntie Reed', 'Professor Mud', 'The Verger',
  'One-Eye', 'Puddle Queen', 'The Librarian', 'Biscuit', 'Old Staircase',
  'Madame Mirror', 'The Orchardist', 'Scarface', 'Tea Leaf', 'The Cantor',
];

export const WEATHERS = [
  { name: 'Bright & Calm', bite: 1.0, rare: 1.0, icon: 'sun' },
  { name: 'Soft Rain',     bite: 1.25, rare: 1.15, icon: 'rain' },
  { name: 'Warm Breeze',   bite: 0.9, rare: 1.3, icon: 'wind' },
  { name: 'Glass Still',   bite: 0.8, rare: 1.5, icon: 'still' },
  { name: 'Frog Chorus',   bite: 1.4, rare: 0.9, icon: 'frog' },
];
