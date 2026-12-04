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
}
