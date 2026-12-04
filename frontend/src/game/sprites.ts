const PALETTE: Record<string, string> = {
  k: '#14110f',
  w: '#ffffff',
  s: '#e5a472',
  S: '#b8764a',
  h: '#ecd27a',
  H: '#b8963e',
  r: '#d8382c',
  x: '#8c1f18',
  b: '#2f62d8',
  B: '#1f2a44',
  n: '#8a5428',
  N: '#4d2d14',
  t: '#d9b38c',
  m: '#f3e6c4',
  g: '#4fbf4a',
  G: '#1f6b2a',
  y: '#f4c83a',
  Y: '#c98f1a',
  o: '#f08a24',
  c: '#9aa0a6',
  C: '#4f555c',
  l: '#d9dde0',
  q: '#f6f2e6',
  j: '#3a2222',
  p: '#f29bb0',
  u: '#2fb5d8',
  v: '#7ad957',
  e: '#d4ecf2',
  E: '#7fa6b3',
  z: '#b02a22',
}

export type SpriteName =
  | 'player'
  | 'zancudo'
  | 'mapache'
  | 'pizote'
  | 'rana'
  | 'terciopelo'
  | 'lapa'
  | 'congo'
  | 'danta'
  | 'cocodrilo'
  | 'jaguar'
  | 'gallopinto'
  | 'tamal'
  | 'chifrijo'
  | 'pipa'
  | 'cafe'
  | 'jocote'
  | 'jocoteIcon'
  | 'bombeta'
  | 'fruta'
  | 'heart'
  | 'machete'
  | 'cacique'

const ART: Record<SpriteName, string[]> = {
  player: [
    '....hhhh....',
    '..hhhhhhhh..',
    '.HhhhhhhhhH.',
    'HHHHHHHHHHHH',
    '...kssssk...',
    '...skssks...',
    '...ssssss...',
    '....sxxs....',
    '..rrrrrrrr..',
    '.srrrwwrrrs.',
    '.s.rrrrrr.s.',
    '...NNNNNN...',
    '...bbbbbb...',
    '...bb..bb...',
    '...bb..bb...',
    '..NNN..NNN..',
  ],
  zancudo: [
    '.l.....l',
    '..l...l.',
    '...lCl..',
    '..CCCCC.',
    'kCCrCC..',
    '..C.C.C.',
    '.C..C..C',
  ],
  mapache: [
    '.C......C...',
    '.cc....cc...',
    '.cccccccc...',
    'cCCwccwCCc..',
    'cCkCccCkCc..',
    '.cccllccc...',
    '..cckkcc..Cc',
    '..cccccccCcC',
    '..cccccccc.c',
    '..cccccccc..',
    '..c.c..c.c..',
    '..k.k..k.k..',
  ],
  pizote: [
    '...........n',
    '..........Nn',
    '..........n.',
    '...nnnnnnnN.',
    '.nnnnnnnnnn.',
    'kntnnnnnnnn.',
    '.ttnnnnnnn..',
    '..nnnnnnnn..',
    '..n.n..n.n..',
    '..N.N..N.N..',
  ],
  rana: [
    '.r....r.',
    'rkr..rkr',
    'rrrrrrrr',
    'rrrBBrrr',
    '.rrrrrr.',
    'bbrrrrbb',
    'b..rr..b',
  ],
  terciopelo: [
    '..............',
    '.ttn....ttn...',
    'tnNnt..tnNnt..',
    'nN.Nnttn..Nnt.',
    '.....nn....Nnyy',
    '...........nkny',
    '............nn.',
  ],
  lapa: [
    '...rr.....',
    '..rrrr....',
    '..rkwrl...',
    '..rrrll...',
    '...rrr....',
    '.yrrrry...',
    'byyrryyb..',
    'bbbrrbbb..',
    'b..rr..b..',
    '...rr.....',
    '...bb.....',
    '...b......',
  ],
  congo: [
    '...NNNNN....',
    '..NNNNNNN...',
    '..NkNNNkN...',
    '..NNtttNN...',
    '...NtktN....',
    '...NNNNN....',
    '.NNNNNNNNN..',
    'N.NNNNNNN.N.',
    'N.NNNNNNN.N.',
    '..NN...NN..N',
    '..NN...NN.N.',
    '..kk...kk...',
  ],
  danta: [
    '....CCCCCCCCC...',
    '..CCCCCCCCCCCCC.',
    '.CCkCCCCCCCCCCCC',
    'CCCCCCCCCCCCCCCC',
    'CC.CCCCCCCCCCCCC',
    'C...CCCCCCCCCCC.',
    '....CCCCCCCCCC..',
    '....CC..CC..CC..',
    '....CC..CC..CC..',
    '....kk..kk..kk..',
  ],
  cocodrilo: [
    '..................',
    '..G.G............',
    '.GGGGGGGGGGGGG....',
    'GgkgggGgggGgggGGG.',
    'GgggggggggggggggGG',
    'wGwGwGgggggggggG.G',
    '.GGGGGGGGGGGGGG...',
    '.G..G.....G...G...',
    '.k..k.....k...k...',
  ],
  jaguar: [
    '.y..y...........',
    'yyyyyy..........',
    'ykyykyyyyyyyyy..',
    'yyyyyyyByyByyyy.',
    'mxyyyByyyyyByyyy',
    '.myyyyyByyByyyy.y',
    '..yyyByyyyyyBy..y',
    '..yyyyyyyyyyyy.y.',
    '...y.y....y.y...',
    '...y.y....y.y...',
    '...k.k....k.k...',
  ],
  gallopinto: [
    '..llllll..',
    '.lqjqqjql.',
    'lqqjqjqqjl',
    'lqjqqqjqql',
    'ljqqjqqjql',
    '.lqqjqqjl.',
    '..llllll..',
  ],
  tamal: [
    '...YYYYYYYY...',
    '..YyyyyyyyyY..',
    '..yymyyyyyyy..',
    '..yyyrynyyoy..',
    '..yoyyyyryyy..',
    '.GYyyynyyyyYG.',
    'GvgYYYYYYYYgvG',
    'GgvggggggggvgG',
    '.GggvgggggvgG.',
    '..GGGGGGGGGG..',
  ],
  chifrijo: [
    '..rgn.rg..',
    '.rgnnrgnt.',
    'rgtnjjrgnt',
    'llllllllll',
    '.lllllll..',
    '..lllll...',
  ],
  pipa: [
    '......w...',
    '.....w....',
    '...GGwG...',
    '..GgggGG..',
    '.GgvgggGG.',
    '.GgggggGG.',
    '.GGgggGGG.',
    '..GGGGGG..',
  ],
  cafe: [
    '..l..l....',
    '...l..l...',
    '.wwwwww...',
    '.wNNNNwww.',
    '.wNNNNw.w.',
    '.wwwwwwww.',
    '..wwwwww..',
  ],
  jocote: ['.gg.', 'gvgG', 'ggGG', '.GG.'],
  jocoteIcon: [
    '.....N..',
    '....NG..',
    '...GGg..',
    '..ggGG..',
    '.gvgggG.',
    'gvvgggGG',
    'gvggggGG',
    'gggggGGG',
    '.ggGGGG.',
    '..GGGG..',
  ],
  bombeta: ['..y.', '.y..', 'rrr.', 'rwr.', 'rrr.'],
  fruta: ['.g.', 'yyy', 'yYy', '.y.'],
  heart: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  machete: [
    '..........wll.',
    '.........wlllc',
    '........wllccC',
    '.......wllccC.',
    '......wllccC..',
    '.....wlccCC...',
    '....wlccC.....',
    '...wlcCC......',
    '..kkcC........',
    '.kNnk.........',
    '.Nyn..........',
    'Nnn...........',
    'Nn............',
  ],
  cacique: [
    '..zzz..',
    '..ryr..',
    '..EwE..',
    '..EwE..',
    '..EwE..',
    '.EweeE.',
    'EweeeeE',
    'EweeeeE',
    'zrrrrrz',
    'zryyyrz',
    'zrywyrz',
    'zrywyrz',
    'zrwwwrz',
    'zrrrrrz',
    'EweeeeE',
    'EweeeeE',
    '.EEEEE.',
  ],
}

export interface Sprite {
  img: HTMLCanvasElement
  flash: HTMLCanvasElement
  w: number
  h: number
}

function render(rows: string[], flash: boolean): HTMLCanvasElement {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = PALETTE[row[x]]
      if (!color) continue
      ctx.fillStyle = flash ? '#ffffff' : color
      ctx.fillRect(x, y, 1, 1)
    }
  })
  return c
}

let cache: Record<SpriteName, Sprite> | null = null

export function sprites(): Record<SpriteName, Sprite> {
  if (cache) return cache
  const out = {} as Record<SpriteName, Sprite>
  for (const name of Object.keys(ART) as SpriteName[]) {
    const img = render(ART[name], false)
    out[name] = { img, flash: render(ART[name], true), w: img.width, h: img.height }
  }
  cache = out
  return out
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  s: Sprite,
  x: number,
  y: number,
  opts: { flip?: boolean; flash?: boolean; scale?: number; alpha?: number } = {},
) {
  const scale = opts.scale ?? 1
  const w = s.w * scale
  const h = s.h * scale
  const img = opts.flash ? s.flash : s.img
  ctx.save()
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha
  ctx.translate(Math.round(x), Math.round(y))
  if (opts.flip) ctx.scale(-1, 1)
  ctx.drawImage(img, Math.round(-w / 2), Math.round(-h / 2), w, h)
  ctx.restore()
}
