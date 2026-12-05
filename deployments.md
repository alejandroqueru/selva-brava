# Despliegues

| Red | Contract ID | Admin | Token | Entrada | Fecha |
|---|---|---|---|---|---|
| Testnet | `CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y` | `GDYFVNZE4GRNWBUY6MRR6ZWBXGSGXUFYYMLFX2VILY6H33PZ5IEMCFM4` | XLM nativo (`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`) | 1 XLM | 2026-12-03 |

- Pozo inicial: 9000 XLM.
- 2026-12-04: actualizado en el mismo lugar (`upgrade`) con el modo cooperativo (`coop_start`, `coop_finish`, `coop_board`, `coop_stats`). WASM `6596dcc4d0766f9a357637777c7f1cd59415d72030df44bf11de0df7d6f39e4d`. El estado se conservó.
- 2026-12-04: segundo `upgrade` con el fondo cooperativo (`pot_open`, `pot_join`, `pot_leave`, `pot_cancel`, `pot_settle`, `get_pot`, `pot_preview`). WASM `6d405095c1227629616ca3807e193398968f55f6c4fcc49bf05d63cc4f85d644`. El estado se conservó.
- 2026-12-04: tercer `upgrade`: la expedición vence en 360 ledgers (~30 min) en vez de 720 (~1 h). WASM `f742333633655c2de92813992b26edf3a87a390d98f678e88465007ea41560dd`. El estado se conservó.
- Explorer: https://stellar.expert/explorer/testnet/contract/CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y
