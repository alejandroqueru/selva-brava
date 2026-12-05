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
  | 'jaguarB'
  | 'jaguarAtk'
  | 'oso'
  | 'osoB'
  | 'boa'
  | 'boaB'
  | 'vampiro'
  | 'vampiroB'
  | 'murcielago'
  | 'saino'
  | 'sainoB'
  | 'sainito'
  | 'cocorey'
  | 'cocoreyB'
  | 'cocoreyAtk'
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
  | 'carreta'
  | 'casita'
  | 'vaca'

function carretaArt(): string[] {
  const W = 34
  const H = 20
  const g = Array.from({ length: H }, () => Array<string>(W).fill('.'))
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c
  }
  for (let x = 20; x < W; x++) set(x, 10, x === W - 1 ? 'N' : 'n')
  for (let y = 0; y <= 8; y++) {
    for (let x = 1; x <= 22; x++) {
      const edge = y === 0 || y === 8 || x === 1 || x === 22
      let c = 'r'
      if (edge) c = 'x'
      else if (y === 1 || y === 7) c = 'y'
      else {
        const cx = 2 + Math.floor((x - 2) / 5) * 5 + 2
        const d = Math.abs(x - cx) + Math.abs(y - 4)
        c = d === 0 ? 'w' : d === 1 ? 'b' : d === 2 ? 'y' : 'o'
      }
      set(x, y, c)
    }
  }
  for (let x = 0; x <= 23; x += 23) for (let y = 0; y <= 9; y++) set(x, y, 'N')
  const wx = 11
  const wy = 12
  const colors = ['y', 'b', 'w', 'g', 'y', 'r', 'w', 'b']
  for (let y = wy - 8; y <= wy + 8; y++) {
    for (let x = wx - 8; x <= wx + 8; x++) {
      const d = Math.hypot(x - wx, y - wy)
      if (d > 7.6) continue
      let c: string
      if (d > 6.5) c = 'N'
      else if (d > 5.5) c = 'r'
      else if (d > 1.6) {
        const sector = Math.floor(((Math.atan2(y - wy, x - wx) + Math.PI) / (Math.PI * 2)) * 16) % 16
        c = d > 3.6 && d < 4.6 ? 'y' : sector % 2 === 0 ? 'x' : colors[(sector >> 1) % colors.length]
      } else c = 'k'
      set(x, y, c)
    }
  }
  return g.map((row) => row.join(''))
}

function casitaArt(): string[] {
  const W = 26
  const H = 21
  const g = Array.from({ length: H }, () => Array<string>(W).fill('.'))
  for (let y = 0; y <= 6; y++) {
    for (let x = Math.max(0, 6 - y); x <= Math.min(W - 1, 19 + y); x++) {
      g[y][x] = y === 6 || y === 0 ? 'x' : (x + y) % 3 === 0 ? 'x' : 'r'
    }
  }
  for (let y = 7; y < H; y++) {
    for (let x = 2; x <= 23; x++) {
      g[y][x] = y >= H - 3 ? 'b' : y === 7 ? 'm' : 'q'
    }
  }
  for (let y = 11; y < H; y++) for (let x = 10; x <= 14; x++) g[y][x] = x === 10 || x === 14 || y === 11 ? 'N' : 'n'
  g[16][13] = 'y'
  for (const wx of [4, 17]) {
    for (let y = 10; y <= 14; y++) {
      for (let x = wx; x <= wx + 4; x++) {
        g[y][x] = x === wx || x === wx + 4 || y === 10 || y === 14 ? 'b' : x === wx + 2 || y === 12 ? 'N' : 'u'
      }
    }
  }
  return g.map((row) => row.join(''))
}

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
  // ---------------------------------------------------------------- jefes
  jaguarB: [
    '.y..y...........',
    'yyyyyy..........',
    'ykyykyyyyyyyyy..',
    'yyyyyyyByyByyyy.',
    'mxyyyByyyyyByyyy',
    '.myyyyyByyByyyy.y',
    '..yyyByyyyyyBy..y',
    '..yyyyyyyyyyyy.y.',
    '..y...y..y...y..',
    '..y...y..y...y..',
    '..k...k..k...k..',
  ],
  jaguarAtk: [
    '..y..y..............',
    '.yyyyyy.............',
    'yykyykyyyyyyyyyy....',
    'yyyyyyyyByyByyyyy...',
    'mxyyyyByyyyyByyyyyy.',
    '.myyyyyyByyByyyyy..y',
    'yy.yyyByyyyyyByy..y.',
    'k...yyyyyyyyyyy.yy..',
    '.............yy.....',
    '..............k.....',
  ],
  oso: [
    '..................NNN....',
    '................NNnnNN...',
    '.........ccccc.NnnnnnNN..',
    '......cccqkkkkcNnnnnnnN..',
    'NNNNNckcqkkkcccccnnnnnN..',
    '.NNNNccqkkcccccccccnnnN..',
    '.....cqkcccccccccccnnN...',
    '......ccccccccccccccC....',
    '......qq.kk....CC..CC....',
    '......kk.kk....kk..kk....',
  ],
  osoB: [
    '..................NNN....',
    '................NNnnNN...',
    '.........ccccc.NnnnnnNN..',
    '......cccqkkkkcNnnnnnnN..',
    'NNNNNckcqkkkcccccnnnnnN..',
    '.NNNNccqkkcccccccccnnnN..',
    '.....cqkcccccccccccnnN...',
    '......ccccccccccccccC....',
    '.......qq.kk..CC....CC...',
    '.......kk.kk..kk....kk...',
  ],
  boa: [
    '...GGGGG..',
    '.GGgvgvgG.',
    'GkgggggggG',
    'GgggvgggvG',
    '.GGgggggG.',
    '...GGGGG..',
  ],
  boaB: [
    '....GGGGG..',
    '..GGgvgvgG.',
    '.GkgggggggG',
    'rrgggvgggvG',
    '..GGgggggG.',
    '....GGGGG..',
  ],
  vampiro: [
    'kk.........j..j.........kk',
    '.kkk.......jjjj.......kkk.',
    '..kjjk....jjjjjj....kjjk..',
    '..kjjjjk..jrjjrj..kjjjjk..',
    '...kjjjjjjjjjjjjjjjjjjk...',
    '....kjjjjjjwjjwjjjjjjk....',
    '.....kkjjjjjjjjjjjjkk.....',
    '.......kk.jjjjjj.kk.......',
    '...........j..j...........',
  ],
  vampiroB: [
    '...........j..j...........',
    '...........jjjj...........',
    '..........jjjjjj..........',
    '..........jrjjrj..........',
    '....kkjjjjjjjjjjjjjjkk....',
    '..kkjjjjjjjwjjwjjjjjjjkk..',
    '.kjjjjjjkjjjjjjjjkjjjjjjk.',
    'kjjjjkk...jjjjjj...kkjjjjk',
    'kjkk.......j..j.......kkjk',
  ],
  murcielago: [
    'kk.....kk',
    '.kj.j.jk.',
    '..jjrjj..',
    '...jjj...',
  ],
  saino: [
    '.......C.C.C.C......',
    '.....CCCCCCCCCCC....',
    '...CCCCCCCCCCCCCCC..',
    '.CkCCCCCCCCCCCCCCCC.',
    'nCCCCCqqCCCCCCCCCCCC',
    'nwCCCCCqqCCCCCCCCCC.',
    '.CCCCCCCqqCCCCCCCCC.',
    '..CCCCCCCCCCCCCCCC..',
    '...CC.CC.....CC.CC..',
    '...kk.kk.....kk.kk..',
  ],
  sainoB: [
    '.......C.C.C.C......',
    '.....CCCCCCCCCCC....',
    '...CCCCCCCCCCCCCCC..',
    '.CkCCCCCCCCCCCCCCCC.',
    'nCCCCCqqCCCCCCCCCCCC',
    'nwCCCCCqqCCCCCCCCCC.',
    '.CCCCCCCqqCCCCCCCCC.',
    '..CCCCCCCCCCCCCCCC..',
    '....CC.CC...CC.CC...',
    '....kk.kk...kk.kk...',
  ],
  sainito: [
    '...CCCCCC..',
    '.CkCCCCCCC.',
    'nCCCqCCCCCC',
    'nwCCCqCCCC.',
    '..C.C..C.C.',
    '..k.k..k.k.',
  ],
  cocorey: [
    '.........G.G.G.G.G.G..........',
    '......GGGGGGGGGGGGGGGGGG......',
    '..GGGGgkgggGgggGgggGgggGGG....',
    'GGGgggggggggggggggggggggggGGG.',
    'wGwGwGwGgggggggggggggggggggGGG',
    'GGGGGGGGGGgggggggggggggggggGG.G',
    '.....GGGGGGGGGGGGGGGGGGGGGG..GG',
    '......GG..GG.........GG..GG...',
    '......kk..kk.........kk..kk...',
  ],
  cocoreyB: [
    '.........G.G.G.G.G.G..........',
    '......GGGGGGGGGGGGGGGGGG......',
    '..GGGGgkgggGgggGgggGgggGGG....',
    'GGGgggggggggggggggggggggggGGG.',
    'wGwGwGwGgggggggggggggggggggGGG',
    'GGGGGGGGGGgggggggggggggggggGG.G',
    '.....GGGGGGGGGGGGGGGGGGGGGG..GG',
    '.......GG..GG.......GG..GG....',
    '.......kk..kk.......kk..kk....',
  ],
  cocoreyAtk: [
    'GGGGG....G.G.G.G.G.G..........',
    'GgggGG.GGGGGGGGGGGGGGGGG......',
    '.wGwGGGGgkgggGgggGgggGgggGG...',
    '....GgggggggggggggggggggggGGG.',
    '..rrrGgggggggggggggggggggggGGG',
    'wGwGwGgggggggggggggggggggGG..G',
    'GGGGGGGGGGGGGGGGGGGGGGGGG...GG',
    '......GG..GG.........GG..GG...',
    '......kk..kk.........kk..kk...',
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
  carreta: carretaArt(),
  casita: casitaArt(),
  vaca: [
    '.k..k..........',
    '.kwwk..........',
    'kwwkw.wwwkkwww.',
    'pwwwwwwwkkkwwwk',
    '.ppwwwwwwkwwwwk',
    '....wkwwwwwwkw.',
    '....wwwwwwwwww.',
    '....w.w....w.w.',
    '....k.k....k.k.',
  ],
}

export interface Sprite {
  img: HTMLCanvasElement
  flash: HTMLCanvasElement
  w: number
  h: number
}

function render(rows: string[], flash: boolean, swap: Record<string, string> = {}): HTMLCanvasElement {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = swap[row[x]] ?? PALETTE[row[x]]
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

export const TEAM_COLORS = ['#d8382c', '#2f8fd8', '#3fae3a', '#a15ad6']

let teamCache: Sprite[] | null = null

export function teamSprites(): Sprite[] {
  if (teamCache) return teamCache
  teamCache = TEAM_COLORS.map((color) => {
    const img = render(ART.player, false, { r: color })
    return { img, flash: render(ART.player, true), w: img.width, h: img.height }
  })
  return teamCache
}
