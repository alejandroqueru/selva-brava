use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// No hay expedición: nunca pagó o expiró (la selva se quedó la entrada).
    NoExpedition = 1,
    /// Ya hay una expedición pagada sin cobrar.
    ExpeditionInProgress = 2,
    /// Más rondas de las posibles en el juego.
    InvalidRounds = 3,
    /// Más tamales de los permitidos (máximo uno por ronda y 10 en total).
    InvalidTamales = 4,
    /// Imposible sobrevivir tantas rondas en tan poco tiempo (antitrampa).
    TooFast = 5,
    /// Monto inválido.
    InvalidAmount = 6,
    /// No hay partida cooperativa abierta para este anfitrión.
    NoCoopRun = 7,
    /// Equipo inválido: 2 a 4 jugadores, sin repetidos.
    InvalidTeam = 8,
    /// Dificultad inválida (0, 1 o 2).
    InvalidDifficulty = 9,
    /// El anfitrión ya tiene un fondo cooperativo abierto.
    PotInProgress = 10,
    /// La partida ya arrancó: no se puede salir ni cancelar.
    PotStarted = 11,
    /// No hay fondo para ese anfitrión, o no sos parte de él.
    NotInPot = 12,
    /// El fondo ya tiene a todos los jugadores (o ya aportaste).
    PotFull = 13,
    /// Faltan aportes: la partida todavía no arrancó.
    PotNotStarted = 14,
    /// Aporte inválido: 1, 2 o 5 veces la entrada.
    InvalidStake = 15,
}
