// Hand-drawn characters and props as little stitch charts. Letters are palette keys (palettes.js).

// walking to the right; legs are swapped per step
const WALK_TOP = [
  '.............k...k....',
  '.............ok.ok....',
  '.............oooooo...',
  '............oooooooo..',
  '............ooookoooo.',
  '.www........ooooooooook',
  'wwwwo.......wwoooowwww.',
  'wwoooo..oooo.wwwwwww..',
  '.ooooooooooooowwww....',
  '..oooooooooooowww.....',
  '...ooooooooooooww.....',
  '......oooooooooooo....',
];
export const FOX_WALK = [
  [...WALK_TOP, '......oo.oo..oo.oo....', '......oo.oo..oo.oo....', '......kk.kk..kk.kk....'],
  [...WALK_TOP, '......oooo...oooo.....', '.....oo..oo.oo..oo....', '.....kk..kk.kk..kk....'],
];

// sitting, side view, one paw held out to the right
export const FOX_SIT = [
  '......k...k......',
  '......ok.ok......',
  '......oooooo.....',
  '.....oooooooo....',
  '.....ooookoooo...',
  '.....oooooooook..',
  '.....wwoooowwww..',
  '......wwwwwww....',
  '......oowwww.....',
  '.....oooowwww....',
  '.....ooooowwwooo.',
  'www.oooooowwwooo.',
  'wwwooooooowww....',
  'wwoooooooowwo....',
  '.oooooooooooo....',
  '..ooooookkkokkk..',
];

// sitting, facing us
export const FOX_FRONT = [
  'k.........k....',
  'ok.......ko....',
  'ooo.....ooo....',
  'ooooooooooo....',
  'ooooooooooo....',
  'ookoooookoo....',
  'wwwooooowww....',
  '.wwwwkwwww.....',
  '..wwwwwww......',
  '..ooowooo...ww.',
  '.ooowwwooo.wwww',
  '.ooowwwooo.owww',
  '.ooowwwooo.oooo',
  '.oooowooooooooo',
  '..kko.okk.oooo.',
];

// sitting with the back to us, tail curled to the right
export const FOX_BACK = [
  '.k.......k.......',
  '.kk.....kk.......',
  '.oko...oko.......',
  '.ooooooooo.......',
  '.ooooooooo.......',
  '.ooooooooo.......',
  'wwoooooooww......',
  '...ooooo.........',
  '..ooooooo....ww..',
  '.ooooooooo..wwww.',
  '.ooooooooo.ooowww',
  'oOoooooooOoooooow',
  'oOoooooooOoooooo.',
  'oOOoooooOOooooo..',
  '.ooooooooooooo...',
];

// small walking fox, for far away
export const FOX_SMALL = [
  ['..........k..k..', '..........okok..', '.ww.......oooo..', 'wwwo.....oookoo.', 'wooo.....oooooook', '.oooo.oo.wwoowww', '..ooooooowwwww..', '...ooooooooww...', '....ooooooooo...', '....oo.o.oo.o...', '....k..k.k..k...'],
  ['..........k..k..', '..........okok..', '.ww.......oooo..', 'wwwo.....oookoo.', 'wooo.....oooooook', '.oooo.oo.wwoowww', '..ooooooowwwww..', '...ooooooooww...', '....ooooooooo...', '....o.oo.o.oo...', '....k.k..k..k...'],
];

// hedgehog in profile, facing left
export const HOG_LEFT = [
  '.....H..H..H...',
  '....Hh.HhHhhH..',
  '...HhhHhhHhhhH.',
  '..thhhhHhhhHhhH',
  '.ttthHhhhhhhhh.',
  '.tkttthhhHhhhHH',
  'kttttthhhhhhhh.',
  '.tttttthhHhhhH.',
  '..ttttttttttt..',
  '....NN....NN...',
];

export const HOG_SMALL = [
  '...H.H.H..',
  '..HhhhhhH.',
  '.HhHhhHhtt',
  '.hhhhhhtkt',
  'HhhHhhttttk',
  '.hhhhhtttt',
  '..N.N..N.N',
];

export const HOG_BACK = [
  '....H..H..H....',
  '..H.hhHhhHh.H..',
  '..hHhhhhhhhHh..',
  '.HhhhHhhHhhhhH.',
  '.hhHhhhhhhhHhh.',
  'HhhhhHhhHhhhhhH',
  '.hHhhhhhhhhhHh.',
  'HhhhHhhhhHhhhhH',
  '.hhhhhhhhhhhhh.',
  '..tt.......tt..',
];

export const HOG_FACE = [
  '..H..H..H..',
  '.HhHhhhHhH.',
  'HhhhhhhhhhH',
  '.hhtttttHh.',
  'HhtkttktthH',
  '.httttttth.',
  '.ttttkttt..',
  '...ttttt...',
];

export const APPLE = [
  '...N.gg',
  '...Ngg.',
  '.rr.rr.',
  'rrrrrrr',
  'rwrrrrR',
  'rrrrrrR',
  '.rrrrR.',
  '..r.R..',
];

export const FISH = [
  '...yy....',
  'y.yyyyy..',
  'yyyyyykyy',
  'yywywyyy.',
  'y..yyy...',
];

// a cloth tied up by its corners
export const BUNDLE = ['.bb..bb.', '..bbbb..', '...bb...', '..bbbb..', '.bbybbb.', 'bbbbbbyb', 'bybbbbbb', 'bbbbybbb', '.bbbbbb.'];
export const TULIP = ['r.r.r', 'rrrrr', 'rrrrr', '.rrr.', '..g..', 'g.g.g', '.ggg.', '..g..'];
export const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
