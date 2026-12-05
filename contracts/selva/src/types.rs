use soroban_sdk::{contracttype, Address, Vec};

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Instance: configuración (token, entrada, admin).
    Config,
    /// Instance: estadísticas globales.
    Global,
    /// Temporary: la expedición pagada y en curso de un jugador.
    Expedition(Address),
    /// Persistent: historial del jugador.
    Player(Address),
    /// Persistent: tabla de las personas más bravas (top 10).
    Leaderboard,
    /// Temporary: partida cooperativa en curso, por anfitrión.
    CoopRun(Address),
    /// Persistent: tabla cooperativa por tamaño de equipo y dificultad.
    CoopBoard(u32, u32),
    /// Instance: contadores del modo cooperativo.
    CoopStats,
    /// Temporary: fondo compartido de una partida cooperativa con plata, por anfitrión.
    CoopPot(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    /// Token con el que se paga la entrada y se cobra (XLM nativo vía SAC).
    pub token: Address,
    /// Precio de la entrada en stroops.
    pub entry_fee: i128,
}

/// Una expedición pagada. Vive en storage **temporal**: hay que cobrarla
/// antes de que expire o la selva se queda con la entrada.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Expedition {
    /// Semilla on-chain que decide el mapa, las oleadas y las comidas.
    pub seed: u64,
    /// Entrada pagada (por si el admin cambia el precio a mitad de partida).
    pub entry_fee: i128,
    pub started_at: u32,
    pub expires_at: u32,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct PlayerStats {
    pub best_rounds: u32,
    pub expeditions: u32,
    pub claims: u32,
    pub total_rounds: u32,
    pub total_tamales: u32,
    pub total_paid: i128,
    pub total_won: i128,
    pub best_reward: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct BraveEntry {
    pub player: Address,
    pub rounds: u32,
    pub reward: i128,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct GlobalStats {
    pub expeditions: u32,
    pub claims: u32,
    pub total_rounds: u32,
    pub total_collected: i128,
    pub total_paid_out: i128,
}

/// Partida cooperativa en curso. La abre el anfitrión y vive en storage
/// temporal con el mismo plazo que una expedición.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoopRun {
    /// Compañeros con wallet (el anfitrión no va acá).
    pub mates: Vec<Address>,
    /// Jugadores en la partida, con o sin wallet (2 a 4).
    pub size: u32,
    /// 0 normal, 1 difícil, 2 pesadilla.
    pub difficulty: u32,
    pub started_at: u32,
}

/// Un equipo en la tabla cooperativa.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoopEntry {
    pub host: Address,
    pub mates: Vec<Address>,
    pub rounds: u32,
    /// Animales espantados entre todo el equipo (desempate).
    pub scared: u32,
    pub ledger: u32,
}

/// Fondo compartido de una partida cooperativa con plata. Cada jugador pone
/// `stake`; cuando están todos, arranca la partida y el reloj antitrampa.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoopPot {
    pub host: Address,
    /// Jugadores que tiene que haber en la partida (2 a 4).
    pub size: u32,
    /// 0 normal, 1 difícil, 2 pesadilla.
    pub difficulty: u32,
    /// Aporte de cada jugador, en stroops.
    pub stake: i128,
    /// Quienes ya pusieron su parte (el anfitrión primero).
    pub players: Vec<Address>,
    pub opened_at: u32,
    /// Ledger en que se completó el equipo (0 mientras se juntan los aportes).
    pub started_at: u32,
    pub expires_at: u32,
}

impl CoopPot {
    /// La partida arranca cuando ya pusieron su parte todos los jugadores.
    pub fn started(&self) -> bool {
        self.players.len() >= self.size
    }
}

/// Resultado de repartir un fondo cooperativo.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PotResult {
    pub rounds: u32,
    /// Multiplicador sobre el aporte de cada uno (10_000 = x1).
    pub multiplier_bps: u32,
    /// Lo que cobró cada jugador.
    pub each: i128,
    /// `true` si el pozo no alcanzaba y se repartió el máximo permitido.
    pub capped: bool,
    /// Puesto en la tabla cooperativa (0 si no entró).
    pub rank: u32,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct CoopStats {
    pub runs: u32,
    pub finished: u32,
}

/// Resultado de cobrar una expedición.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ClaimResult {
    pub rounds: u32,
    pub tamales: u32,
    /// Multiplicador sobre la entrada, en puntos básicos (10_000 = x1).
    pub multiplier_bps: u32,
    pub reward: i128,
    /// `true` si el pozo no alcanzaba y se pagó el máximo permitido.
    pub capped: bool,
}
