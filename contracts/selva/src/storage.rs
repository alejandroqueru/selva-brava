//! Estrategia de TTL.
//!
//! | Dato              | Storage    | TTL                         | Por qué |
//! |-------------------|------------|-----------------------------|---------|
//! | Config, Global    | instance   | 30 días, renovado al jugar  | El contrato debe vivir mientras se use |
//! | Expedition        | temporary  | 360 ledgers (~30 min), fijo | Plazo para jugar y cobrar; si expira, la entrada queda en el pozo |
//! | Player            | persistent | 60 días, renovado al jugar  | Historial valioso, pero sin renta eterna para inactivos |
//! | Leaderboard       | persistent | 90 días, renovado al entrar | Dato compartido más importante |
//! | CoopRun           | temporary  | 360 ledgers (~30 min), fijo | Plazo para terminar la partida cooperativa |
//! | CoopBoard         | persistent | 90 días, renovado al usarla | Tablas cooperativas por equipo y dificultad |
//! | CoopStats         | instance   | igual que Config            | Contadores pequeños |
//! | CoopPot           | temporary  | 360 ledgers (~30 min), fijo | Plazo del fondo compartido; si nadie reparte, queda en el pozo |

use soroban_sdk::{Address, Env, Vec};

use crate::types::{
    BraveEntry, Config, CoopEntry, CoopPot, CoopRun, CoopStats, DataKey, Expedition, GlobalStats,
    PlayerStats,
};

pub const DAY_IN_LEDGERS: u32 = 17_280;

pub const INSTANCE_BUMP: u32 = 30 * DAY_IN_LEDGERS;
pub const INSTANCE_THRESHOLD: u32 = INSTANCE_BUMP - DAY_IN_LEDGERS;

pub const PLAYER_BUMP: u32 = 60 * DAY_IN_LEDGERS;
pub const PLAYER_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;

pub const BOARD_BUMP: u32 = 90 * DAY_IN_LEDGERS;
pub const BOARD_THRESHOLD: u32 = 60 * DAY_IN_LEDGERS;

/// Plazo de una expedición: 360 ledgers ≈ 30 minutos. NO se renueva: es un
/// límite duro para jugar y cobrar.
pub const EXPEDITION_TTL: u32 = 360;

pub const BOARD_SIZE: u32 = 10;

// ---------------------------------------------------------------- instance

pub fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_THRESHOLD, INSTANCE_BUMP);
}

pub fn get_config(env: &Env) -> Config {
    env.storage().instance().get(&DataKey::Config).unwrap()
}

pub fn set_config(env: &Env, config: &Config) {
    env.storage().instance().set(&DataKey::Config, config);
}

pub fn get_global(env: &Env) -> GlobalStats {
    env.storage()
        .instance()
        .get(&DataKey::Global)
        .unwrap_or_default()
}

pub fn set_global(env: &Env, stats: &GlobalStats) {
    env.storage().instance().set(&DataKey::Global, stats);
}

// --------------------------------------------------------------- temporary

pub fn get_expedition(env: &Env, player: &Address) -> Option<Expedition> {
    env.storage()
        .temporary()
        .get(&DataKey::Expedition(player.clone()))
}

pub fn set_expedition(env: &Env, player: &Address, exp: &Expedition) {
    let key = DataKey::Expedition(player.clone());
    let storage = env.storage().temporary();
    storage.set(&key, exp);
    storage.extend_ttl(&key, EXPEDITION_TTL, EXPEDITION_TTL);
}

pub fn remove_expedition(env: &Env, player: &Address) {
    env.storage()
        .temporary()
        .remove(&DataKey::Expedition(player.clone()));
}

// -------------------------------------------------------------- persistent

pub fn get_player(env: &Env, player: &Address) -> PlayerStats {
    env.storage()
        .persistent()
        .get(&DataKey::Player(player.clone()))
        .unwrap_or_default()
}

pub fn set_player(env: &Env, player: &Address, stats: &PlayerStats) {
    let key = DataKey::Player(player.clone());
    let storage = env.storage().persistent();
    storage.set(&key, stats);
    storage.extend_ttl(&key, PLAYER_THRESHOLD, PLAYER_BUMP);
}

pub fn get_board(env: &Env) -> Vec<BraveEntry> {
    env.storage()
        .persistent()
        .get(&DataKey::Leaderboard)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn set_board(env: &Env, board: &Vec<BraveEntry>) {
    let storage = env.storage().persistent();
    storage.set(&DataKey::Leaderboard, board);
    storage.extend_ttl(&DataKey::Leaderboard, BOARD_THRESHOLD, BOARD_BUMP);
}

/// Mantiene viva la tabla aunque nadie la mejore: se llama en cada entrada.
pub fn touch_board(env: &Env) {
    let storage = env.storage().persistent();
    if storage.has(&DataKey::Leaderboard) {
        storage.extend_ttl(&DataKey::Leaderboard, BOARD_THRESHOLD, BOARD_BUMP);
    }
}

// ------------------------------------------------------------ cooperativo

pub fn get_coop_run(env: &Env, host: &Address) -> Option<CoopRun> {
    env.storage()
        .temporary()
        .get(&DataKey::CoopRun(host.clone()))
}

pub fn set_coop_run(env: &Env, host: &Address, run: &CoopRun) {
    let key = DataKey::CoopRun(host.clone());
    let storage = env.storage().temporary();
    storage.set(&key, run);
    storage.extend_ttl(&key, EXPEDITION_TTL, EXPEDITION_TTL);
}

pub fn remove_coop_run(env: &Env, host: &Address) {
    env.storage()
        .temporary()
        .remove(&DataKey::CoopRun(host.clone()));
}

pub fn get_coop_board(env: &Env, size: u32, difficulty: u32) -> Vec<CoopEntry> {
    env.storage()
        .persistent()
        .get(&DataKey::CoopBoard(size, difficulty))
        .unwrap_or_else(|| Vec::new(env))
}

pub fn set_coop_board(env: &Env, size: u32, difficulty: u32, board: &Vec<CoopEntry>) {
    let key = DataKey::CoopBoard(size, difficulty);
    let storage = env.storage().persistent();
    storage.set(&key, board);
    storage.extend_ttl(&key, BOARD_THRESHOLD, BOARD_BUMP);
}

pub fn get_coop_stats(env: &Env) -> CoopStats {
    env.storage()
        .instance()
        .get(&DataKey::CoopStats)
        .unwrap_or_default()
}

pub fn set_coop_stats(env: &Env, stats: &CoopStats) {
    env.storage().instance().set(&DataKey::CoopStats, stats);
}

/// El fondo tiene un plazo fijo desde que se abre: `fresh` solo al crearlo.
pub fn set_coop_pot(env: &Env, pot: &CoopPot, fresh: bool) {
    let key = DataKey::CoopPot(pot.host.clone());
    let storage = env.storage().temporary();
    storage.set(&key, pot);
    if fresh {
        storage.extend_ttl(&key, EXPEDITION_TTL, EXPEDITION_TTL);
    }
}

pub fn get_coop_pot(env: &Env, host: &Address) -> Option<CoopPot> {
    env.storage()
        .temporary()
        .get(&DataKey::CoopPot(host.clone()))
}

pub fn remove_coop_pot(env: &Env, host: &Address) {
    env.storage()
        .temporary()
        .remove(&DataKey::CoopPot(host.clone()));
}
