# Selva Brava · Frontend

React + Vite + TypeScript. El juego corre en un `<canvas>` de 480×270 escalado en pixel art; todo el arte está dibujado en código (`src/game/sprites.ts`).

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # dist/ (lo publica GitHub Pages)
```

| Carpeta | Qué tiene |
|---|---|
| `src/game/` | Motor del survivor: sprites, mundo procedural, fauna, comidas, armas, rondas |
| `src/components/` | Lobby, HUD, mejoras y pantalla de cobro |
| `src/stellar.ts` | Lecturas y transacciones (`enter`, `claim`) vía Soroban RPC |
| `src/wallet.ts` | Stellar Wallets Kit |

Variables opcionales: `VITE_CONTRACT_ID`, `VITE_RPC_URL`.
