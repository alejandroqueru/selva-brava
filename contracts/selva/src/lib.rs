#![no_std]
//! # Selva Brava 🌿
//!
//! Survivor de fauna costarricense. El contrato maneja la economía y las
//! reglas de cada expedición:
//!
//! 1. `enter`: pagás la entrada (XLM) al pozo y recibís una **semilla
//!    on-chain** que decide el mapa, las oleadas de animales y las comidas.
//! 2. Jugás en el navegador: cada ronda que sobrevivís sube el multiplicador;
//!    cada **tamal** que comés suma +5 % a la recompensa.
//! 3. `claim`: el contrato valida que tus rondas sean posibles en el tiempo
//!    transcurrido (antitrampa por ledgers), calcula el premio y te paga.
//!
//! La expedición vive en storage temporal con un plazo de ~1 hora: si no
//! cobrás a tiempo, la selva se queda con tu entrada.

use soroban_sdk::{contract, contractimpl, token, Address, BytesN, Env, Vec};

mod errors;
mod storage;
mod types;

pub use errors::Error;
pub use storage::{BOARD_SIZE, EXPEDITION_TTL};
pub use types::{BraveEntry, ClaimResult, Config, Expedition, GlobalStats, PlayerStats};

/// Rondas mínimas para cobrar algo.
pub const MIN_ROUNDS_TO_WIN: u32 = 3;
/// Rondas máximas del juego.
pub const MAX_ROUNDS: u32 = 30;
/// Una ronda dura 30 s ≈ 6 ledgers; exigimos al menos 5 (margen).
pub const MIN_LEDGERS_PER_ROUND: u32 = 5;
/// Cada tamal suma +5 % a la recompensa…
pub const TAMAL_BONUS_BPS: u32 = 500;
/// …hasta 10 tamales (+50 %).
pub const MAX_TAMALES: u32 = 10;
/// Ningún cobro puede llevarse más de la mitad del pozo.
pub const MAX_POOL_SHARE_BPS: i128 = 5_000;

const BPS: i128 = 10_000;

#[contract]
pub struct Selva;

#[contractimpl]
impl Selva {
    pub fn __constructor(env: Env, admin: Address, token: Address, entry_fee: i128) {
        if entry_fee <= 0 {
            panic!("entry fee must be positive");
        }
        storage::set_config(
            &env,
            &Config {
                admin,
                token,
                entry_fee,
            },
        );
        storage::extend_instance(&env);
    }

    // ------------------------------------------------------------ juego

    /// Paga la entrada y abre una expedición con semilla aleatoria.
    pub fn enter(env: Env, player: Address) -> Result<Expedition, Error> {
        player.require_auth();
        storage::extend_instance(&env);

        if storage::get_expedition(&env, &player).is_some() {
            return Err(Error::ExpeditionInProgress);
        }

        let config = storage::get_config(&env);
        token::Client::new(&env, &config.token).transfer(
            &player,
            &env.current_contract_address(),
            &config.entry_fee,
        );

        let now = env.ledger().sequence();
        let exp = Expedition {
            seed: env.prng().gen::<u64>(),
            entry_fee: config.entry_fee,
            started_at: now,
            expires_at: now + EXPEDITION_TTL,
        };
        storage::set_expedition(&env, &player, &exp);

        let mut stats = storage::get_player(&env, &player);
        stats.expeditions += 1;
        stats.total_paid += config.entry_fee;
        storage::set_player(&env, &player, &stats);

        let mut global = storage::get_global(&env);
        global.expeditions += 1;
        global.total_collected += config.entry_fee;
        storage::set_global(&env, &global);

        storage::touch_board(&env);
        Ok(exp)
    }

    /// Cierra la expedición y paga según las rondas sobrevividas y los tamales.
    pub fn claim(env: Env, player: Address, rounds: u32, tamales: u32) -> Result<ClaimResult, Error> {
        player.require_auth();
        storage::extend_instance(&env);

        let exp = storage::get_expedition(&env, &player).ok_or(Error::NoExpedition)?;
        if rounds > MAX_ROUNDS {
            return Err(Error::InvalidRounds);
        }
        if tamales > rounds || tamales > MAX_TAMALES {
            return Err(Error::InvalidTamales);
        }
        let elapsed = env.ledger().sequence() - exp.started_at;
        if rounds * MIN_LEDGERS_PER_ROUND > elapsed {
            return Err(Error::TooFast);
        }

        let config = storage::get_config(&env);
        let token = token::Client::new(&env, &config.token);
        let contract = env.current_contract_address();

        let multiplier_bps = multiplier_bps(rounds, tamales);
        let full = exp.entry_fee * multiplier_bps as i128 / BPS;
        let cap = token.balance(&contract) * MAX_POOL_SHARE_BPS / BPS;
        let capped = full > cap;
        let reward = if capped { cap } else { full };

        storage::remove_expedition(&env, &player);
        if reward > 0 {
            token.transfer(&contract, &player, &reward);
        }

        let mut stats = storage::get_player(&env, &player);
        stats.claims += 1;
        stats.total_rounds += rounds;
        stats.total_tamales += tamales;
        stats.total_won += reward;
        if rounds > stats.best_rounds {
            stats.best_rounds = rounds;
        }
        if reward > stats.best_reward {
            stats.best_reward = reward;
        }
        storage::set_player(&env, &player, &stats);

        let mut global = storage::get_global(&env);
        global.claims += 1;
        global.total_rounds += rounds;
        global.total_paid_out += reward;
        storage::set_global(&env, &global);

        if rounds > 0 {
            update_board(&env, &player, rounds, reward);
        }

        Ok(ClaimResult {
            rounds,
            tamales,
            multiplier_bps,
            reward,
            capped,
        })
    }

    /// Cualquiera puede donar al pozo de premios.
    pub fn fund(env: Env, from: Address, amount: i128) -> Result<i128, Error> {
        from.require_auth();
        storage::extend_instance(&env);
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let config = storage::get_config(&env);
        let token = token::Client::new(&env, &config.token);
        let contract = env.current_contract_address();
        token.transfer(&from, &contract, &amount);
        Ok(token.balance(&contract))
    }

    // ------------------------------------------------------------ lectura

    pub fn config(env: Env) -> Config {
        storage::get_config(&env)
    }

    /// Saldo del pozo de premios.
    pub fn pool(env: Env) -> i128 {
        let config = storage::get_config(&env);
        token::Client::new(&env, &config.token).balance(&env.current_contract_address())
    }

    pub fn get_expedition(env: Env, player: Address) -> Option<Expedition> {
        storage::get_expedition(&env, &player)
    }

    pub fn get_player(env: Env, player: Address) -> PlayerStats {
        storage::get_player(&env, &player)
    }

    pub fn leaderboard(env: Env) -> Vec<BraveEntry> {
        storage::get_board(&env)
    }

    pub fn stats(env: Env) -> GlobalStats {
        storage::get_global(&env)
    }

    /// Premio que pagaría una expedición (sin el tope del pozo).
    pub fn preview(env: Env, rounds: u32, tamales: u32) -> i128 {
        let fee = storage::get_config(&env).entry_fee;
        fee * multiplier_bps(rounds.min(MAX_ROUNDS), tamales.min(rounds).min(MAX_TAMALES)) as i128
            / BPS
    }

    // -------------------------------------------------------------- admin

    pub fn set_entry_fee(env: Env, entry_fee: i128) -> Result<(), Error> {
        let mut config = storage::get_config(&env);
        config.admin.require_auth();
        if entry_fee <= 0 {
            return Err(Error::InvalidAmount);
        }
        config.entry_fee = entry_fee;
        storage::set_config(&env, &config);
        storage::extend_instance(&env);
        Ok(())
    }

    /// Retira fondos del pozo (solo admin).
    pub fn withdraw(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        let config = storage::get_config(&env);
        config.admin.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        token::Client::new(&env, &config.token).transfer(
            &env.current_contract_address(),
            &to,
            &amount,
        );
        Ok(())
    }

    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) {
        storage::get_config(&env).admin.require_auth();
        storage::extend_instance(&env);
        env.deployer().update_current_contract_wasm(new_wasm_hash);
    }
}

// ---------------------------------------------------------------- reglas

/// Multiplicador sobre la entrada (puntos básicos), progresivo por rondas:
///
/// `base(r) = 1000·(r−2) + 50·(r−2)²` desde la ronda 3, y cada tamal +5 %.
///
/// | Rondas | x      |
/// |--------|--------|
/// | 0–2    | 0      |
/// | 3      | 0.105  |
/// | 5      | 0.345  |
/// | 8      | 0.78   |
/// | 10     | 1.12 ← recuperás la entrada |
/// | 15     | 2.145  |
/// | 20     | 3.42   |
/// | 30     | 6.72   |
pub fn multiplier_bps(rounds: u32, tamales: u32) -> u32 {
    if rounds < MIN_ROUNDS_TO_WIN {
        return 0;
    }
    let r = rounds - 2;
    let base = 1_000 * r + 50 * r * r;
    base * (10_000 + TAMAL_BONUS_BPS * tamales) / 10_000
}

/// Top `BOARD_SIZE` por rondas (desempate: mayor premio). Un lugar por jugador.
fn update_board(env: &Env, player: &Address, rounds: u32, reward: i128) {
    let mut board = storage::get_board(env);
    let better = |r: u32, w: i128, e: &BraveEntry| r > e.rounds || (r == e.rounds && w > e.reward);

    if let Some(i) = board.iter().position(|e| e.player == *player) {
        let current = board.get_unchecked(i as u32);
        if !better(rounds, reward, &current) {
            return;
        }
        board.remove(i as u32);
    }
    let pos = board
        .iter()
        .position(|e| better(rounds, reward, &e))
        .map(|p| p as u32)
        .unwrap_or(board.len());
    if pos >= BOARD_SIZE {
        return;
    }
    board.insert(
        pos,
        BraveEntry {
            player: player.clone(),
            rounds,
            reward,
        },
    );
    while board.len() > BOARD_SIZE {
        board.pop_back();
    }
    storage::set_board(env, &board);
}

#[cfg(test)]
mod test;
