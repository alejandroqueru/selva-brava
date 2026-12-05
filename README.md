# 🌿 Selva Brava

> **Pagás la entrada, sobrevivís a la fauna brava de Costa Rica ronda tras ronda y cobrás más entre más aguantés.**

Survivor en pixel art 2D ambientado en un potrero en medio de la selva tica. Los animales llegan en oleadas, tus armas atacan solas y las comidas típicas te dan bonificaciones. La economía (entrada, semilla de la partida, validación y premio) vive en un contrato inteligente en **Stellar Soroban**.

| | |
|---|---|
| 🎮 **Jugar** | **https://alejandroqueru.github.io/selva-brava/** |
| 📜 **Contrato (Testnet)** | [`CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y`](https://stellar.expert/explorer/testnet/contract/CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y) |
| 💰 Entrada | 1 XLM de Testnet · pozo inicial de 9000 XLM |
| 🤝 Cooperativo | 2 a 4 jugadores por P2P (WebRTC), gratis, con clasificación on-chain |
| 🦀 Stack | Rust + soroban-sdk 26 · React + Vite + TypeScript + Canvas · Passkey Kit · Stellar Wallets Kit · Trystero |

---

## 🕹️ Cómo se juega

1. **Creá tu wallet con un passkey** 🔑: escribí tu nombre, tocá **Crear wallet con passkey** y confirmá con tu huella, Face ID o PIN. En un solo paso se crea una **smart wallet** en Testnet y se le cargan 100 XLM de prueba. Sin extensiones ni frases semilla. *(También podés usar Freighter, xBull, Lobstr, Albedo, Hana… con **Usar Freighter u otra wallet**.)*
2. **Pagá la entrada (1 XLM)**. El contrato abre tu **expedición** y genera una **semilla aleatoria on-chain** que decide el mapa, las oleadas de animales y las comidas.
3. **Sobreviví.** Moverte: `WASD` o flechas (en el celular, arrastrá el dedo). Pausa: `P` o `Esc`. La partida arranca **a pantalla completa y sin bordes**; con **🗗 Achicar** o la tecla `F` la pasás a ventana. Música: botón **🔊 Música** arriba o tecla `M` para apagarla o prenderla. Tus armas atacan solas:
   - 🗡️ **Machete**: machetazo automático al animal más cercano.
   - **Honda de jocotes**: dispara jocotes al más cercano.
   - 🧨 **Bombetas** y 🌶️ **aura de chile**: se desbloquean como mejoras.
4. Cada ronda dura **30 s**. Al superarla elegís una mejora entre 3: armas, 🩴 **chancletas** (+12 % velocidad), ❤️ **cachique** (+20 vida máxima), 👒 **chonete** (−10 % daño) o 🤲 **agarrado** (agarrás comida de más lejos).
5. **Cada 5 rondas llega un jefe distinto** (jaguar, oso caballo, boa, murciélago vampiro, saíno rey y cocodrilo rey), cada uno con su sprite y sus propios ataques animados. Antes de cada golpe el suelo se marca en **rojo**: si te salís a tiempo, no te pega. En las demás rondas, desde la 2, arrancás rodeado por una **manada** que entra desde todos lados. De noche (ronda 18 en adelante) salen las luciérnagas.
6. **El mapa es infinito.** Se genera por pedazos a partir de la semilla de la expedición: potreros con cercas, vacas, casitas de adobe y bananos; campo abierto; selva espesa; caminos de lastre con **carretas típicas** pintadas y puentes de madera; y **lagos** con nenúfares. En el agua todo va más lento… menos el cocodrilo, que nada más rápido. Los animales que dejás muy atrás vuelven a aparecer cerca.
7. **Cuando caés o te rendís, cobrás.** El contrato te paga según las rondas superadas.

También hay un modo **🎮 Practicar gratis** sin wallet, para que cualquiera pruebe el juego.

## 🤝 Modo cooperativo (2 a 4 jugadores, gratis o con fondo)

Desde el inicio tocá **Cooperativo** y llegás a un hub con todo a mano:

- **Con amigos:** **Crear sala** te da un código de 4 letras (y un enlace `?sala=CÓDIGO`) para compartir, o escribí el código de un amigo para **unirte**.
- **Buscar partida:** elegí equipo (Dúo, Trío, Escuadra o cualquiera) y dificultad, y te aparecen las salas abiertas que coinciden, con su aporte (o gratis) y cuántos lugares quedan. La lista se actualiza sola y entrás a la que quieras. Buscar nunca crea una sala.
- **Salas públicas:** la lista de salas abiertas de otros jugadores, para entrar con un toque.
- **Invitaciones:** dentro de una sala ves quién está en línea y lo invitás. Las invitaciones que te llegan aparecen en su panel para aceptar o descartar.
- **Clasificación cooperativa on-chain:** top 10 por tamaño de equipo y dificultad (Normal, Difícil, Pesadilla).

### 💰 Con fondo compartido

En la sala, el anfitrión elige **Fondo por persona**: *Gratis*, **1, 2 o 5 XLM**. Con fondo:

1. **Abrir el fondo:** el anfitrión pone su parte (`pot_open`) y a cada compañero le aparece **💰 Poner mis X XLM** (`pot_join`). Todos necesitan su propia wallet.
2. **Con el último aporte arranca la partida**, y también el reloj antitrampa. Antes de eso, cualquiera se puede bajar y recuperar su plata (`pot_leave`), o el anfitrión cancela y se les devuelve a todos (`pot_cancel`).
3. **El equipo juega contra el pozo.** Al final, cualquiera del equipo toca **Repartir el fondo** (`pot_settle`) y **todos cobran lo mismo**: `aporte × multiplicador`.

El multiplicador es el de solitario (sin tamales), ajustado por dificultad y tamaño del equipo:

| | Normal | Difícil | Pesadilla |
|---|---|---|---|
| Bono por dificultad | x1 | x1.5 | x2 |
| Recuperan la plata (dúo) | ronda 10 | ronda 8 | ronda 7 |
| Ronda 15, aporte de 1 XLM (dúo) | 1,93 XLM | 2,9 XLM | 3,86 XLM |
| Ronda 30, aporte de 1 XLM (dúo) | 6,05 XLM | 9,07 XLM | 12,1 XLM |

Entre más grande el equipo, más fácil: dúo x0.9, trío x0.85, escuadra x0.8. Con menos de 3 rondas nadie cobra y la plata queda en el pozo. Como en solitario, el total que se reparte nunca pasa de la mitad del pozo. Si nadie reparte en 30 minutos, el fondo expira y también queda en el pozo.

**Reglas en equipo:** cada quien tiene su color y su manada. Si tu vida llega a 0 quedás **caído** 60 s; si un compañero se te queda al lado 3 s, te levanta con 40 % de vida. Si nadie llega, quedás fuera hasta la siguiente ronda. Al terminar cada ronda todos vuelven y cada uno elige su propia mejora. La partida termina cuando no queda nadie en pie. Los jefes tienen más vida entre más grande sea el equipo.

**Cómo funciona por dentro:**

- **Red P2P sin servidor** con [Trystero](https://github.com/dmotz/trystero): WebRTC entre navegadores, con relays públicos de Nostr solo para encontrarse. GitHub Pages sigue siendo un sitio estático.
- **El anfitrión manda:** simula la partida completa y manda fotos del estado 15 veces por segundo. Cada cliente mueve su personaje al toque (sin esperar la red), manda su posición 20 veces por segundo e interpola a los animales.
- **On-chain:** en una sala gratis, si el anfitrión tiene wallet, al arrancar firma `coop_start` con las direcciones del equipo y al final `coop_finish` (solo la gloria en la tabla). Con fondo se usan `pot_*` y cada quien firma su propio aporte. Las dos usan la misma antitrampa por ledgers que en solitario.
- **Búsqueda y salas públicas:** las salas públicas (gratis o con fondo) se anuncian por P2P; *Buscar partida* las filtra por equipo y dificultad.

> Mantené la pestaña del juego visible: el navegador frena las pestañas en segundo plano. El modo cooperativo compensa con un reloj de respaldo, pero se juega mejor al frente.

### 🐾 Fauna brava (los animales no salen lastimados: solo se espantan)

| Animal | Desde | Cómo ataca |
|---|---|---|
| Zancudo | Ronda 1 | En enjambre, zigzaguea |
| Mapache | Ronda 1 | Te persigue |
| Pizote | Ronda 2 | Llega en manada |
| Rana venenosa | Ronda 3 | A saltos rápidos |
| Terciopelo | Ronda 4 | Se prepara y lanza un ataque relámpago |
| Lapa roja | Ronda 5 | Vuela en curvas |
| Mono congo | Ronda 6 | Te tira frutas desde lejos (¡AUUU!) |
| Danta | Ronda 8 | Tanque lento y resistente |
| Cocodrilo del Tárcoles | Ronda 12 | Tanque que pega duro; en los lagos es más rápido |

### 👑 Jefes (uno distinto cada 5 rondas)

Cada ataque se avisa con una marca roja en el suelo que se va llenando; el golpe cae cuando se llena.

| Jefe | Ronda | Ataques |
|---|---|---|
| 🐆 **Jaguar** | 5 | Zarpazo en abanico · salta y cae sobre tu posición |
| **Oso caballo** | 10 | Lengüetazo de 3 metros · hormigueros que revientan alrededor tuyo |
| **Boa constrictora** | 15 | Anillo que se cierra sobre vos · coletazo en círculo |
| **Murciélago vampiro** | 20 | Chillido en ondas · picada en línea recta · llama a su colonia |
| **Saíno rey** | 25 | Estampida de la manada en tres carriles · doble embestida |
| **Cocodrilo rey** | 30 | Mordida · coletazo giratorio · olas del Tárcoles |

### 🍽️ Comidas típicas (bonificadores)

| Comida | Efecto |
|---|---|
| **Gallo pinto** | +35 de vida |
| **Tamal** | **+5 % a la recompensa on-chain** (cuenta uno por ronda superada, máximo 10 = +50 %) |
| **Chifrijo** | Daño x2 por 10 s |
| **Agua de pipa** | Velocidad +50 % por 10 s y +10 de vida |
| **Café chorreado** | Ataques el doble de rápido por 10 s |

Los jefes siempre sueltan un tamal y un gallo pinto cuando se espantan.

### 💰 Recompensa (entre más rondas, más ganás)

Multiplicador sobre la entrada: `base(r) = 1000·(r−2) + 50·(r−2)²` puntos básicos desde la ronda 3, por `(1 + 5 % × tamales)`.

| Rondas superadas | Multiplicador | Cobrás (entrada 1 XLM) |
|---|---|---|
| 0–2 | x0 | 0 |
| 3 | x0.105 | 0.105 XLM |
| 5 | x0.345 | 0.345 XLM |
| 8 | x0.78 | 0.78 XLM |
| **10** | **x1.12** | **1.12 XLM ← recuperás la entrada** |
| 15 | x2.145 | 2.145 XLM |
| 20 | x3.42 | 3.42 XLM |
| 30 | x6.72 | 6.72 XLM (10.08 con 10 tamales) |

Ningún cobro puede llevarse más del **50 % del pozo**, así el contrato nunca se queda sin fondos.

---

## 🔑 Wallet con passkey (Passkey Kit)

El registro usa [`passkey-kit`](https://github.com/stellar/passkey-kit) para que la persona entre con la biometría de su teléfono o compu:

1. **Registro:** WebAuthn crea un passkey **secp256r1** en el dispositivo. Con esa llave pública se despliega una **smart wallet** (un contrato Soroban cuyo `__check_auth` verifica firmas del passkey). Su dirección `C…` es la cuenta del jugador.
2. **Carga inicial:** se le transfieren 100 XLM de Testnet a la smart wallet (botón **➕ XLM** para recargar).
3. **Jugar y cobrar:** `enter` y `claim` piden `player.require_auth()`. La app simula la transacción, toma la autorización de la wallet y la firma con el passkey (`signAuthEntry`). El contrato del juego no cambió: una wallet `C…` y una `G…` se tratan igual.
4. **Volver a entrar:** **Ya tengo passkey: entrar** reconecta la wallet. En el mismo dispositivo usa el registro guardado; en otro (con el passkey sincronizado en iCloud o Google) busca la wallet en el indexador público de Mercury y verifica su creación on-chain.

**¿Quién paga las comisiones?** Passkey Kit está pensado para que un relayer (OpenZeppelin Channels) pague las comisiones desde un servidor. Como este frontend es estático (GitHub Pages) y vive en Testnet, el navegador crea una **cuenta de comisiones** local, la fondea con **Friendbot** y la usa como fuente de las transacciones. La smart wallet solo firma su autorización. No hay secretos en el código publicado. En mainnet ese papel lo cumpliría un relayer detrás de un proxy de servidor.

> Los passkeys pertenecen a un dominio: uno creado en `localhost` no sirve en la página publicada y viceversa.

## ⏳ Cómo usé el TTL (y por qué)

| Dato | Storage | TTL | Cuándo se extiende | Por qué |
|---|---|---|---|---|
| `Config`, `Global`, `CoopStats` | **instance** | 30 días | En cada `enter`/`claim`/`fund`, solo si quedan < 29 días | Configuración y contadores: el contrato (y su WASM) debe vivir mientras alguien juegue. |
| `Expedition(jugador)` | **temporary** | **360 ledgers ≈ 30 minutos, fijo** | **Nunca** se extiende | Es el **plazo de la partida**: tenés 30 minutos desde que pagás para jugar y cobrar (una partida completa de 30 rondas dura ~15). Si no cobrás, la entrada expira sola y **queda en el pozo** para los demás. Es efímera, así que no tiene sentido pagar renta persistente; y nadie tiene que limpiarla. |
| `Player(jugador)` | **persistent** | 60 días | Al jugar, solo si quedan < 30 días | Tu historial (mejor ronda, ganado, pagado, tamales) no debe perderse, pero tampoco se paga renta eterna por cuentas inactivas. |
| `Leaderboard` | **persistent** | 90 días | Al mejorarla **y en cada entrada** si quedan < 60 días | El dato compartido más valioso: se mantiene vivo mientras haya actividad, aunque nadie lo supere. |
| `CoopRun(anfitrión)` | **temporary** | 360 ledgers ≈ 30 minutos, fijo | Nunca | La partida cooperativa abierta: mismo reloj que la expedición, sin plata de por medio. |
| `CoopPot(anfitrión)` | **temporary** | 360 ledgers ≈ 30 minutos, fijo | Nunca (unirse no lo renueva) | El fondo compartido: si nadie lo reparte a tiempo, la plata queda en el pozo. |
| `CoopBoard(tamaño, dificultad)` | **persistent** | 90 días | Al registrar una partida | Una tabla por combinación de equipo y dificultad. |

### Decisiones clave

- **El TTL es parte de las reglas:** la expedición temporal es el reloj de la partida. El frontend muestra el **"PLAZO ON-CHAIN"** en el HUD con la cuenta regresiva real (`expires_at` contra el último ledger).
- **El TTL de la expedición no se renueva a propósito.** Si cada acción lo extendiera, alguien podría dejar una expedición abierta para siempre. Con un plazo fijo, toda entrada se resuelve en 30 minutos: cobrada o perdida.
- **Antitrampa con ledgers:** como el juego corre en el navegador, el contrato no puede ver la partida. Sí puede exigir que el tiempo sea posible: `claim` rechaza (`TooFast`) si `rondas × 5 ledgers > ledgers transcurridos desde enter`, porque una ronda dura 30 s ≈ 6 ledgers. También limita los tamales a uno por ronda y a 10 en total, las rondas a 30, y el premio al 50 % del pozo.
- **Umbral + extensión** (`extend_ttl(threshold, extend_to)`): las entradas largas solo se extienden cuando bajan del umbral, así no se paga una extensión en cada transacción. Hay tests que lo demuestran.
- **Las vistas no extienden TTL** porque se usan por simulación.

> ℹ️ **Honestidad técnica:** el puntaje lo reporta el cliente. La validación por tiempo y los topes limitan lo que alguien podría ganar con trampa, pero no lo eliminan. Para dinero real habría que agregar una prueba de la partida (por ejemplo, repetir en el servidor las entradas del jugador con la semilla on-chain) o un oráculo. Para Testnet y el bootcamp es un equilibrio razonable.

Código: [`storage.rs`](contracts/selva/src/storage.rs) (TTL), [`lib.rs`](contracts/selva/src/lib.rs) (reglas), [`test.rs`](contracts/selva/src/test.rs) (34 tests).

---

## 📜 Contrato

**Dirección en Testnet:** `CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y`
**Token:** XLM nativo (SAC `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`)

| Función | Descripción |
|---|---|
| `__constructor(admin, token, entry_fee)` | Configura el juego. |
| `enter(player) -> Expedition` | Cobra la entrada, genera la semilla y abre la expedición temporal. |
| `claim(player, rounds, tamales) -> ClaimResult` | Valida, calcula y paga el premio; actualiza historial y tabla. |
| `fund(from, amount)` | Cualquiera puede donar al pozo. |
| `config()`, `pool()`, `get_expedition(p)`, `get_player(p)`, `leaderboard()`, `stats()`, `preview(r, t)` | Lecturas. |
| `coop_start(host, mates, size, difficulty)` | Abre una partida cooperativa gratis (equipo de 2 a 4, dificultad 0 a 2). |
| `coop_finish(host, rounds, scared) -> u32` | Valida el tiempo y registra al equipo; devuelve el puesto (0 si no entró al top 10). |
| `coop_board(size, difficulty)`, `coop_stats()` | Clasificación cooperativa y contadores. |
| `pot_open(host, size, difficulty, stake)` | Abre un fondo cooperativo y pone el aporte del anfitrión (1, 2 o 5 veces la entrada). |
| `pot_join(player, host)` | Pone el aporte de un compañero; con el último arranca la partida. |
| `pot_leave(player, host)`, `pot_cancel(host)` | Antes de arrancar: devuelven el aporte de uno o de todos. |
| `pot_settle(caller, host, rounds, scared) -> PotResult` | Cualquiera del equipo reparte: todos cobran lo mismo y el equipo entra en la tabla. |
| `get_pot(host)`, `pot_preview(rounds, size, difficulty)` | Lecturas. |
| `set_entry_fee`, `withdraw`, `upgrade` | Solo admin. |

**Errores:** `1 NoExpedition`, `2 ExpeditionInProgress`, `3 InvalidRounds`, `4 InvalidTamales`, `5 TooFast`, `6 InvalidAmount`, `7 NoCoopRun`, `8 InvalidTeam`, `9 InvalidDifficulty`, `10 PotInProgress`, `11 PotStarted`, `12 NotInPot`, `13 PotFull`, `14 PotNotStarted`, `15 InvalidStake`.

### Desde la CLI

```bash
ID=CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y
stellar keys generate yo --network testnet --fund
stellar contract invoke --id $ID --source yo --network testnet -- enter --player yo
# …esperá al menos rondas × 25 s…
stellar contract invoke --id $ID --source yo --network testnet -- claim --player yo --rounds 3 --tamales 1
stellar contract invoke --id $ID --source yo --network testnet -- leaderboard
```

---

## 🛠️ Desarrollo local

```bash
cargo test                 # 34 tests del contrato
./scripts/deploy.sh        # compila, despliega en Testnet y fondea el pozo

cd frontend
npm install
npm run dev                # http://localhost:5173
```

## 📁 Estructura

```text
contracts/selva/src
├── lib.rs        # entrada, cobro, antitrampa, fórmula de premio
├── storage.rs    # estrategia de TTL
├── types.rs · errors.rs
└── test.rs
frontend/src
├── game/         # motor survivor: sprites pixel art, mundo, fauna, comidas, armas
├── components/   # lobby, HUD, mejoras, fin de partida
├── coop/         # hub cooperativo, salas P2P (Trystero) y partida en equipo
├── music.ts      # música de fondo original generada con Web Audio (marimba y chiptune)
├── stellar.ts    # Soroban RPC, envío de transacciones y firma con passkey
├── passkey.ts    # Passkey Kit: crear, conectar y firmar con la smart wallet
└── wallet.ts     # Stellar Wallets Kit
```

---

Hecho con 🌿, gallo pinto y ☕ chorreado para el **Pura Vida Bootcamp** 🇨🇷
