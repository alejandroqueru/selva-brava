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
//! La expedición vive en storage temporal con un plazo de ~30 minutos: si no
//! cobrás a tiempo, la selva se queda con tu entrada.
//!
//! **Modo cooperativo** (gratis): el anfitrión abre la partida con
//! `coop_start`, juegan juntos por P2P y al final `coop_finish` registra al
//! equipo en la tabla de su tamaño (dúo, trío, escuadra) y dificultad, con
//! la misma antitrampa por ledgers.
//!
//! **Cooperativo con fondo**: el anfitrión abre un fondo con `pot_open` y
//! cada compañero pone la misma plata con `pot_join`. Cuando están todos,
//! arranca la partida. Al final cualquiera del equipo llama `pot_settle`: el
//! equipo juega contra el pozo y todos cobran lo mismo, según las rondas, la
//! dificultad y el tamaño del equipo. Antes de arrancar, `pot_leave` y
//! `pot_cancel` devuelven los aportes.

use soroban_sdk::{contract, contractimpl, token, Address, BytesN, Env, Vec};

mod errors;
mod storage;
mod types;

pub use errors::Error;
pub use storage::{BOARD_SIZE, EXPEDITION_TTL};
pub use types::{
    BraveEntry, ClaimResult, Config, CoopEntry, CoopPot, CoopRun, CoopStats, Expedition,
    GlobalStats, PlayerStats, PotResult,
};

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
/// Equipos cooperativos: de 2 a 4 jugadores.
pub const MIN_TEAM: u32 = 2;
pub const MAX_TEAM: u32 = 4;
/// Dificultades cooperativas: normal, difícil y pesadilla.
pub const DIFFICULTIES: u32 = 3;
/// Aportes permitidos en un fondo cooperativo, en veces la entrada.
pub const STAKE_STEPS: [i128; 3] = [1, 2, 5];
/// Bono por dificultad sobre el multiplicador: normal x1, difícil x1.5, pesadilla x2.
pub const DIFFICULTY_BPS: [u32; 3] = [10_000, 15_000, 20_000];
/// Ajuste por tamaño de equipo (entre más, más fácil): dúo, trío, escuadra.
pub const TEAM_BPS: [u32; 3] = [9_000, 8_500, 8_000];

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
    pub fn claim(
        env: Env,
        player: Address,
        rounds: u32,
        tamales: u32,
    ) -> Result<ClaimResult, Error> {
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

    // ------------------------------------------------------- cooperativo

    /// Abre una partida cooperativa. Solo firma el anfitrión; `mates` son los
    /// compañeros que tienen wallet y `size` cuenta a todos los jugadores.
    /// Si el anfitrión tenía otra partida abierta, se reemplaza.
    pub fn coop_start(
        env: Env,
        host: Address,
        mates: Vec<Address>,
        size: u32,
        difficulty: u32,
    ) -> Result<CoopRun, Error> {
        host.require_auth();
        storage::extend_instance(&env);

        if !(MIN_TEAM..=MAX_TEAM).contains(&size) || mates.len() >= size {
            return Err(Error::InvalidTeam);
        }
        for (i, m) in mates.iter().enumerate() {
            if m == host || mates.iter().skip(i + 1).any(|o| o == m) {
                return Err(Error::InvalidTeam);
            }
        }
        if difficulty >= DIFFICULTIES {
            return Err(Error::InvalidDifficulty);
        }

        let run = CoopRun {
            mates,
            size,
            difficulty,
            started_at: env.ledger().sequence(),
        };
        storage::set_coop_run(&env, &host, &run);

        let mut stats = storage::get_coop_stats(&env);
        stats.runs += 1;
        storage::set_coop_stats(&env, &stats);
        Ok(run)
    }

    /// Cierra la partida cooperativa y, si da la talla, mete al equipo en la
    /// tabla. Devuelve el puesto (1 = primero) o 0 si no entró.
    pub fn coop_finish(env: Env, host: Address, rounds: u32, scared: u32) -> Result<u32, Error> {
        host.require_auth();
        storage::extend_instance(&env);

        let run = storage::get_coop_run(&env, &host).ok_or(Error::NoCoopRun)?;
        if rounds > MAX_ROUNDS {
            return Err(Error::InvalidRounds);
        }
        let now = env.ledger().sequence();
        if rounds * MIN_LEDGERS_PER_ROUND > now - run.started_at {
            return Err(Error::TooFast);
        }
        storage::remove_coop_run(&env, &host);

        let mut stats = storage::get_coop_stats(&env);
        stats.finished += 1;
        storage::set_coop_stats(&env, &stats);

        if rounds == 0 {
            return Ok(0);
        }
        let entry = CoopEntry {
            host,
            mates: run.mates,
            rounds,
            scared,
            ledger: now,
        };
        Ok(update_coop_board(&env, run.size, run.difficulty, entry))
    }

    pub fn coop_board(env: Env, size: u32, difficulty: u32) -> Vec<CoopEntry> {
        storage::get_coop_board(&env, size, difficulty)
    }

    pub fn get_coop_run(env: Env, host: Address) -> Option<CoopRun> {
        storage::get_coop_run(&env, &host)
    }

    pub fn coop_stats(env: Env) -> CoopStats {
        storage::get_coop_stats(&env)
    }

    // ------------------------------------------ cooperativo con fondo

    /// El anfitrión abre el fondo y pone su parte. `stake` tiene que ser 1, 2
    /// o 5 veces la entrada.
    pub fn pot_open(
        env: Env,
        host: Address,
        size: u32,
        difficulty: u32,
        stake: i128,
    ) -> Result<CoopPot, Error> {
        host.require_auth();
        storage::extend_instance(&env);

        if !(MIN_TEAM..=MAX_TEAM).contains(&size) {
            return Err(Error::InvalidTeam);
        }
        if difficulty >= DIFFICULTIES {
            return Err(Error::InvalidDifficulty);
        }
        let config = storage::get_config(&env);
        if !STAKE_STEPS.iter().any(|k| k * config.entry_fee == stake) {
            return Err(Error::InvalidStake);
        }
        if storage::get_coop_pot(&env, &host).is_some() {
            return Err(Error::PotInProgress);
        }

        deposit(&env, &config, &host, stake);
        let now = env.ledger().sequence();
        let mut players = Vec::new(&env);
        players.push_back(host.clone());
        let pot = CoopPot {
            host,
            size,
            difficulty,
            stake,
            players,
            opened_at: now,
            started_at: 0,
            expires_at: now + EXPEDITION_TTL,
        };
        storage::set_coop_pot(&env, &pot, true);
        Ok(pot)
    }

    /// Un compañero pone su parte. Con el último aporte arranca la partida.
    pub fn pot_join(env: Env, player: Address, host: Address) -> Result<CoopPot, Error> {
        player.require_auth();
        storage::extend_instance(&env);

        let mut pot = storage::get_coop_pot(&env, &host).ok_or(Error::NotInPot)?;
        if pot.started() || pot.players.contains(&player) {
            return Err(Error::PotFull);
        }
        let config = storage::get_config(&env);
        deposit(&env, &config, &player, pot.stake);
        pot.players.push_back(player);
        if pot.players.len() == pot.size {
            pot.started_at = env.ledger().sequence();
            let mut stats = storage::get_coop_stats(&env);
            stats.runs += 1;
            storage::set_coop_stats(&env, &stats);
        }
        storage::set_coop_pot(&env, &pot, false);
        Ok(pot)
    }

    /// Antes de arrancar, un compañero se baja y recupera su aporte.
    pub fn pot_leave(env: Env, player: Address, host: Address) -> Result<CoopPot, Error> {
        player.require_auth();
        storage::extend_instance(&env);

        let mut pot = storage::get_coop_pot(&env, &host).ok_or(Error::NotInPot)?;
        if pot.started() {
            return Err(Error::PotStarted);
        }
        if player == host {
            return Err(Error::NotInPot);
        }
        let i = pot.players.first_index_of(&player).ok_or(Error::NotInPot)?;
        pot.players.remove(i);
        refund(&env, &player, pot.stake);
        storage::set_coop_pot(&env, &pot, false);
        Ok(pot)
    }

    /// Antes de arrancar, el anfitrión cancela y se les devuelve a todos.
    pub fn pot_cancel(env: Env, host: Address) -> Result<(), Error> {
        host.require_auth();
        storage::extend_instance(&env);

        let pot = storage::get_coop_pot(&env, &host).ok_or(Error::NotInPot)?;
        if pot.started() {
            return Err(Error::PotStarted);
        }
        for p in pot.players.iter() {
            refund(&env, &p, pot.stake);
        }
        storage::remove_coop_pot(&env, &host);
        Ok(())
    }

    /// Reparte el fondo al final de la partida. Lo puede pedir cualquiera del
    /// equipo y todos cobran lo mismo: `aporte × coop_multiplier_bps`, con
    /// el total limitado a la mitad del pozo.
    pub fn pot_settle(
        env: Env,
        caller: Address,
        host: Address,
        rounds: u32,
        scared: u32,
    ) -> Result<PotResult, Error> {
        caller.require_auth();
        storage::extend_instance(&env);

        let pot = storage::get_coop_pot(&env, &host).ok_or(Error::NotInPot)?;
        if !pot.players.contains(&caller) {
            return Err(Error::NotInPot);
        }
        if !pot.started() {
            return Err(Error::PotNotStarted);
        }
        if rounds > MAX_ROUNDS {
            return Err(Error::InvalidRounds);
        }
        let now = env.ledger().sequence();
        if rounds * MIN_LEDGERS_PER_ROUND > now - pot.started_at {
            return Err(Error::TooFast);
        }
        storage::remove_coop_pot(&env, &host);

        let config = storage::get_config(&env);
        let token = token::Client::new(&env, &config.token);
        let contract = env.current_contract_address();
        let n = pot.players.len() as i128;

        let multiplier = coop_multiplier_bps(rounds, pot.size, pot.difficulty);
        let full = pot.stake * multiplier as i128 / BPS;
        let cap = token.balance(&contract) * MAX_POOL_SHARE_BPS / BPS / n;
        let capped = full > cap;
        let each = if capped { cap } else { full };

        for p in pot.players.iter() {
            if each > 0 {
                token.transfer(&contract, &p, &each);
            }
            let mut stats = storage::get_player(&env, &p);
            stats.total_won += each;
            storage::set_player(&env, &p, &stats);
        }
        let mut global = storage::get_global(&env);
        global.total_paid_out += each * n;
        storage::set_global(&env, &global);

        let mut stats = storage::get_coop_stats(&env);
        stats.finished += 1;
        storage::set_coop_stats(&env, &stats);

        let rank = if rounds == 0 {
            0
        } else {
            let mut mates = pot.players.clone();
            mates.remove(0);
            let entry = CoopEntry {
                host,
                mates,
                rounds,
                scared,
                ledger: now,
            };
            update_coop_board(&env, pot.size, pot.difficulty, entry)
        };

        Ok(PotResult {
            rounds,
            multiplier_bps: multiplier,
            each,
            capped,
            rank,
        })
    }

    pub fn get_pot(env: Env, host: Address) -> Option<CoopPot> {
        storage::get_coop_pot(&env, &host)
    }

    /// Multiplicador cooperativo sin cobrar nada (para la interfaz).
    pub fn pot_preview(_env: Env, rounds: u32, size: u32, difficulty: u32) -> u32 {
        coop_multiplier_bps(rounds, size, difficulty)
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

/// Multiplicador de cada jugador en un fondo cooperativo: el de solitario
/// (sin tamales) × bono de dificultad × ajuste por tamaño de equipo.
///
/// Se recupera el aporte en la ronda 10 en normal (dúo), en la 8 en difícil
/// y en la 7 en pesadilla.
pub fn coop_multiplier_bps(rounds: u32, size: u32, difficulty: u32) -> u32 {
    if !(MIN_TEAM..=MAX_TEAM).contains(&size) || difficulty >= DIFFICULTIES {
        return 0;
    }
    let base = multiplier_bps(rounds, 0) as u64;
    let d = DIFFICULTY_BPS[difficulty as usize] as u64;
    let t = TEAM_BPS[(size - MIN_TEAM) as usize] as u64;
    (base * d / 10_000 * t / 10_000) as u32
}

fn deposit(env: &Env, config: &Config, player: &Address, stake: i128) {
    let token = token::Client::new(env, &config.token);
    token.transfer(player, &env.current_contract_address(), &stake);
    let mut stats = storage::get_player(env, player);
    stats.total_paid += stake;
    storage::set_player(env, player, &stats);
    let mut global = storage::get_global(env);
    global.total_collected += stake;
    storage::set_global(env, &global);
}

fn refund(env: &Env, player: &Address, stake: i128) {
    let config = storage::get_config(env);
    let token = token::Client::new(env, &config.token);
    token.transfer(&env.current_contract_address(), player, &stake);
    let mut stats = storage::get_player(env, player);
    stats.total_paid -= stake;
    storage::set_player(env, player, &stats);
    let mut global = storage::get_global(env);
    global.total_collected -= stake;
    storage::set_global(env, &global);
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

/// Top `BOARD_SIZE` equipos por rondas (desempate: más animales espantados).
/// Un mismo anfitrión con los mismos compañeros ocupa un solo lugar.
fn update_coop_board(env: &Env, size: u32, difficulty: u32, entry: CoopEntry) -> u32 {
    let mut board = storage::get_coop_board(env, size, difficulty);
    let better = |a: &CoopEntry, b: &CoopEntry| {
        a.rounds > b.rounds || (a.rounds == b.rounds && a.scared > b.scared)
    };

    if let Some(i) = board
        .iter()
        .position(|e| e.host == entry.host && e.mates == entry.mates)
    {
        if !better(&entry, &board.get_unchecked(i as u32)) {
            return 0;
        }
        board.remove(i as u32);
    }
    let pos = board
        .iter()
        .position(|e| better(&entry, &e))
        .map(|p| p as u32)
        .unwrap_or(board.len());
    if pos >= BOARD_SIZE {
        return 0;
    }
    board.insert(pos, entry);
    while board.len() > BOARD_SIZE {
        board.pop_back();
    }
    storage::set_coop_board(env, size, difficulty, &board);
    pos + 1
}

#[cfg(test)]
mod test;
