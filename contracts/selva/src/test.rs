#![cfg(test)]
extern crate std;

use super::*;
use crate::storage::{BOARD_BUMP, DAY_IN_LEDGERS, INSTANCE_BUMP, PLAYER_BUMP};
use crate::types::DataKey;
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _, Temporary as _},
        Address as _, Ledger,
    },
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};

const FEE: i128 = 10_000_000; // 1 XLM
const POOL: i128 = 1_000 * FEE;

struct T {
    env: Env,
    game: SelvaClient<'static>,
    xlm: TokenClient<'static>,
    mint: StellarAssetClient<'static>,
}

fn setup() -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.sequence_number = 1_000;
        l.min_temp_entry_ttl = 16;
        l.min_persistent_entry_ttl = 4_096;
        l.max_entry_ttl = 200 * DAY_IN_LEDGERS;
    });
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let xlm = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let id = env.register(Selva, (&admin, &sac.address(), FEE));
    let game = SelvaClient::new(&env, &id);

    mint.mint(&admin, &POOL);
    game.fund(&admin, &POOL);
    T {
        env,
        game,
        xlm,
        mint,
    }
}

fn player(t: &T) -> Address {
    let p = Address::generate(&t.env);
    t.mint.mint(&p, &(100 * FEE));
    p
}

fn advance(t: &T, ledgers: u32) {
    t.env.ledger().with_mut(|l| l.sequence_number += ledgers);
}

// --------------------------------------------------------------- reglas

#[test]
fn multiplier_is_progressive() {
    assert_eq!(multiplier_bps(0, 0), 0);
    assert_eq!(multiplier_bps(2, 0), 0);
    assert_eq!(multiplier_bps(3, 0), 1_050);
    assert_eq!(multiplier_bps(10, 0), 11_200);
    assert_eq!(multiplier_bps(30, 0), 67_200);
    let mut last = 0;
    for r in 3..=MAX_ROUNDS {
        let m = multiplier_bps(r, 0);
        assert!(m > last, "más rondas => más premio");
        last = m;
    }
}

#[test]
fn tamales_add_five_percent_each() {
    assert_eq!(multiplier_bps(10, 1), 11_200 * 105 / 100);
    assert_eq!(multiplier_bps(10, 10), 11_200 * 150 / 100);
}

#[test]
fn enter_charges_fee_and_opens_expedition() {
    let t = setup();
    let p = player(&t);
    let exp = t.game.enter(&p);
    assert_eq!(t.xlm.balance(&p), 99 * FEE);
    assert_eq!(t.game.pool(), POOL + FEE);
    assert_eq!(exp.entry_fee, FEE);
    assert_eq!(exp.started_at, 1_000);
    assert_eq!(exp.expires_at, 1_000 + EXPEDITION_TTL);
    assert_eq!(t.game.get_expedition(&p), Some(exp));
    assert_eq!(t.game.get_player(&p).expeditions, 1);
    assert_eq!(t.game.stats().total_collected, FEE);
}

#[test]
fn cannot_enter_twice() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    assert_eq!(t.game.try_enter(&p), Err(Ok(Error::ExpeditionInProgress)));
}

#[test]
fn seeds_differ_between_expeditions() {
    let t = setup();
    let a = t.game.enter(&player(&t));
    let b = t.game.enter(&player(&t));
    assert_ne!(a.seed, b.seed);
}

#[test]
fn claim_pays_by_rounds_and_tamales() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 12 * MIN_LEDGERS_PER_ROUND);
    let res = t.game.claim(&p, &12, &4);
    let expected = FEE * multiplier_bps(12, 4) as i128 / 10_000;
    assert_eq!(res.reward, expected);
    assert!(!res.capped);
    assert_eq!(t.xlm.balance(&p), 99 * FEE + expected);
    assert_eq!(t.game.get_expedition(&p), None);

    let s = t.game.get_player(&p);
    assert_eq!(s.best_rounds, 12);
    assert_eq!(s.total_won, expected);
    assert_eq!(s.total_tamales, 4);
}

#[test]
fn few_rounds_pay_nothing_but_close_expedition() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 20);
    let res = t.game.claim(&p, &2, &0);
    assert_eq!(res.reward, 0);
    assert_eq!(t.xlm.balance(&p), 99 * FEE);
    assert_eq!(t.game.get_expedition(&p), None);
    // Puede volver a entrar.
    t.game.enter(&p);
}

#[test]
fn claim_without_expedition_fails() {
    let t = setup();
    let p = player(&t);
    assert_eq!(t.game.try_claim(&p, &1, &0), Err(Ok(Error::NoExpedition)));
}

#[test]
fn anti_cheat_rounds_need_time() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 10 * MIN_LEDGERS_PER_ROUND - 1);
    assert_eq!(t.game.try_claim(&p, &10, &0), Err(Ok(Error::TooFast)));
    advance(&t, 1);
    assert!(t.game.try_claim(&p, &10, &0).is_ok());
}

#[test]
fn rejects_impossible_rounds_and_tamales() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 200);
    assert_eq!(
        t.game.try_claim(&p, &(MAX_ROUNDS + 1), &0),
        Err(Ok(Error::InvalidRounds))
    );
    assert_eq!(t.game.try_claim(&p, &5, &6), Err(Ok(Error::InvalidTamales)));
    assert_eq!(
        t.game.try_claim(&p, &20, &11),
        Err(Ok(Error::InvalidTamales))
    );
}

#[test]
fn payout_is_capped_to_half_the_pool() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let xlm = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let id = env.register(Selva, (&admin, &sac.address(), FEE));
    let game = SelvaClient::new(&env, &id);

    let p = Address::generate(&env);
    mint.mint(&p, &FEE);
    game.enter(&p); // pozo = 1 XLM
    env.ledger()
        .with_mut(|l| l.sequence_number += 30 * MIN_LEDGERS_PER_ROUND);
    let res = game.claim(&p, &30, &10);
    assert!(res.capped);
    assert_eq!(res.reward, FEE / 2);
    assert_eq!(xlm.balance(&p), FEE / 2);
}

#[test]
fn leaderboard_sorted_unique_and_capped() {
    let t = setup();
    let players: std::vec::Vec<Address> = (0..BOARD_SIZE + 3).map(|_| player(&t)).collect();
    for (i, p) in players.iter().enumerate() {
        t.game.enter(p);
        advance(&t, 200);
        t.game.claim(p, &((i as u32 % 25) + 1), &0);
    }
    // El primero mejora: no se duplica.
    let first = &players[0];
    t.game.enter(first);
    advance(&t, 200);
    t.game.claim(first, &28, &0);

    let board = t.game.leaderboard();
    assert_eq!(board.len(), BOARD_SIZE);
    assert_eq!(board.get(0).unwrap().player, *first);
    let mut seen = std::vec::Vec::new();
    let mut last = u32::MAX;
    for e in board.iter() {
        assert!(e.rounds <= last);
        last = e.rounds;
        assert!(!seen.contains(&e.player));
        seen.push(e.player.clone());
    }
}

#[test]
fn preview_matches_formula() {
    let t = setup();
    assert_eq!(t.game.preview(&10, &0), FEE * 11_200 / 10_000);
    assert_eq!(
        t.game.preview(&99, &99),
        FEE * multiplier_bps(30, 10) as i128 / 10_000
    );
}

#[test]
fn admin_can_change_fee() {
    let t = setup();
    t.game.set_entry_fee(&(2 * FEE));
    let p = player(&t);
    let exp = t.game.enter(&p);
    assert_eq!(exp.entry_fee, 2 * FEE);
    assert_eq!(t.xlm.balance(&p), 98 * FEE);
}

// ------------------------------------------------------------------ TTL

#[test]
fn expedition_lives_in_temporary_storage_for_half_an_hour() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    let ttl = t.env.as_contract(&t.game.address, || {
        t.env
            .storage()
            .temporary()
            .get_ttl(&DataKey::Expedition(p.clone()))
    });
    assert_eq!(ttl, EXPEDITION_TTL);
}

#[test]
fn expired_expedition_forfeits_entry_to_pool() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, EXPEDITION_TTL + 1);
    assert_eq!(t.game.get_expedition(&p), None);
    assert_eq!(t.game.try_claim(&p, &10, &0), Err(Ok(Error::NoExpedition)));
    assert_eq!(t.game.pool(), POOL + FEE, "la entrada quedó en el pozo");
    // El historial persiste y puede volver a entrar.
    assert_eq!(t.game.get_player(&p).expeditions, 1);
    t.game.enter(&p);
}

#[test]
fn player_and_board_use_long_persistent_ttl() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 50);
    t.game.claim(&p, &5, &1);
    t.env.as_contract(&t.game.address, || {
        let s = t.env.storage().persistent();
        assert!(s.get_ttl(&DataKey::Player(p.clone())) >= PLAYER_BUMP - 50);
        assert_eq!(s.get_ttl(&DataKey::Leaderboard), BOARD_BUMP);
    });
}

#[test]
fn player_ttl_only_extends_below_threshold() {
    let t = setup();
    let p = player(&t);
    let ttl = || {
        t.env.as_contract(&t.game.address, || {
            t.env
                .storage()
                .persistent()
                .get_ttl(&DataKey::Player(p.clone()))
        })
    };
    t.game.enter(&p);
    t.game.claim(&p, &0, &0);
    assert_eq!(ttl(), PLAYER_BUMP);

    advance(&t, 20 * DAY_IN_LEDGERS);
    t.game.enter(&p);
    t.game.claim(&p, &0, &0);
    assert_eq!(
        ttl(),
        PLAYER_BUMP - 20 * DAY_IN_LEDGERS,
        "40 días > umbral: no se paga extensión"
    );

    advance(&t, 20 * DAY_IN_LEDGERS);
    t.game.enter(&p);
    assert_eq!(ttl(), PLAYER_BUMP, "20 días < umbral: se renueva");
}

#[test]
fn entering_keeps_leaderboard_and_instance_alive() {
    let t = setup();
    let p = player(&t);
    t.game.enter(&p);
    advance(&t, 50);
    t.game.claim(&p, &6, &0);
    let board_ttl = || {
        t.env.as_contract(&t.game.address, || {
            t.env.storage().persistent().get_ttl(&DataKey::Leaderboard)
        })
    };
    let instance_ttl = || {
        t.env
            .as_contract(&t.game.address, || t.env.storage().instance().get_ttl())
    };

    // Día 25: alguien entra. La instancia se renueva; la tabla (65 días) aún no.
    advance(&t, 25 * DAY_IN_LEDGERS);
    t.game.enter(&player(&t));
    assert_eq!(instance_ttl(), INSTANCE_BUMP);
    assert_eq!(board_ttl(), BOARD_BUMP - 25 * DAY_IN_LEDGERS);

    // Día 50: a la tabla le quedan 40 días (< umbral de 60) y se renueva
    // aunque nadie la haya mejorado.
    advance(&t, 25 * DAY_IN_LEDGERS);
    t.game.enter(&player(&t));
    assert_eq!(board_ttl(), BOARD_BUMP);
    assert_eq!(t.game.leaderboard().len(), 1);
}

// ---------------------------------------------------------- cooperativo

fn team(t: &T, n: usize) -> (Address, soroban_sdk::Vec<Address>) {
    let host = Address::generate(&t.env);
    let mut mates = soroban_sdk::Vec::new(&t.env);
    for _ in 1..n {
        mates.push_back(Address::generate(&t.env));
    }
    (host, mates)
}

#[test]
fn coop_run_records_team_on_its_board() {
    let t = setup();
    let (host, mates) = team(&t, 3);
    let run = t.game.coop_start(&host, &mates, &3, &1);
    assert_eq!(run.size, 3);
    assert!(t.game.get_coop_run(&host).is_some());

    advance(&t, 60);
    assert_eq!(t.game.coop_finish(&host, &8, &420), 1);
    assert!(t.game.get_coop_run(&host).is_none());

    let board = t.game.coop_board(&3, &1);
    assert_eq!(board.len(), 1);
    assert_eq!(board.get(0).unwrap().mates, mates);
    assert_eq!(board.get(0).unwrap().rounds, 8);
    assert!(t.game.coop_board(&2, &1).is_empty());
    assert!(t.game.coop_board(&3, &0).is_empty());
    assert_eq!(
        t.game.coop_stats(),
        CoopStats {
            runs: 1,
            finished: 1
        }
    );
}

#[test]
fn coop_is_free() {
    let t = setup();
    let (host, mates) = team(&t, 2);
    let pool = t.game.pool();
    t.game.coop_start(&host, &mates, &2, &0);
    advance(&t, 20);
    t.game.coop_finish(&host, &3, &10);
    assert_eq!(t.game.pool(), pool);
    assert_eq!(t.xlm.balance(&host), 0);
}

#[test]
fn coop_mates_without_wallet_still_count_in_size() {
    let t = setup();
    let (host, _) = team(&t, 1);
    let none = soroban_sdk::Vec::new(&t.env);
    t.game.coop_start(&host, &none, &4, &2);
    advance(&t, 30);
    assert_eq!(t.game.coop_finish(&host, &5, &1), 1);
    assert_eq!(t.game.coop_board(&4, &2).len(), 1);
}

#[test]
fn coop_rejects_bad_teams_and_difficulty() {
    let t = setup();
    let (host, mates) = team(&t, 3);
    assert_eq!(
        t.game.try_coop_start(&host, &mates, &1, &0),
        Err(Ok(Error::InvalidTeam))
    );
    assert_eq!(
        t.game.try_coop_start(&host, &mates, &5, &0),
        Err(Ok(Error::InvalidTeam))
    );
    assert_eq!(
        t.game.try_coop_start(&host, &mates, &2, &0),
        Err(Ok(Error::InvalidTeam))
    );
    let mut dup = mates.clone();
    dup.push_back(mates.get(0).unwrap());
    assert_eq!(
        t.game.try_coop_start(&host, &dup, &4, &0),
        Err(Ok(Error::InvalidTeam))
    );
    let mut with_host = soroban_sdk::Vec::new(&t.env);
    with_host.push_back(host.clone());
    assert_eq!(
        t.game.try_coop_start(&host, &with_host, &2, &0),
        Err(Ok(Error::InvalidTeam))
    );
    assert_eq!(
        t.game.try_coop_start(&host, &mates, &3, &3),
        Err(Ok(Error::InvalidDifficulty))
    );
}

#[test]
fn coop_anti_cheat_and_missing_run() {
    let t = setup();
    let (host, mates) = team(&t, 2);
    assert_eq!(
        t.game.try_coop_finish(&host, &3, &0),
        Err(Ok(Error::NoCoopRun))
    );
    t.game.coop_start(&host, &mates, &2, &0);
    advance(&t, 10);
    assert_eq!(
        t.game.try_coop_finish(&host, &3, &0),
        Err(Ok(Error::TooFast))
    );
    assert_eq!(
        t.game.try_coop_finish(&host, &31, &0),
        Err(Ok(Error::InvalidRounds))
    );
    assert_eq!(t.game.coop_finish(&host, &2, &0), 1);
}

#[test]
fn coop_board_sorted_unique_and_capped() {
    let t = setup();
    let (host, mates) = team(&t, 2);
    t.game.coop_start(&host, &mates, &2, &0);
    advance(&t, 200);
    t.game.coop_finish(&host, &10, &100);
    t.game.coop_start(&host, &mates, &2, &0);
    advance(&t, 200);
    assert_eq!(t.game.coop_finish(&host, &6, &999), 0);
    assert_eq!(t.game.coop_board(&2, &0).len(), 1);

    for i in 0..12u32 {
        let (h, m) = team(&t, 2);
        t.game.coop_start(&h, &m, &2, &0);
        advance(&t, 200);
        t.game.coop_finish(&h, &(i % 10 + 1), &i);
    }
    let board = t.game.coop_board(&2, &0);
    assert_eq!(board.len(), 10);
    assert_eq!(board.get(0).unwrap().host, host);
    for i in 1..board.len() {
        let (a, b) = (board.get(i - 1).unwrap(), board.get(i).unwrap());
        assert!(a.rounds > b.rounds || (a.rounds == b.rounds && a.scared >= b.scared));
    }
}

#[test]
fn coop_run_lives_half_an_hour_in_temporary_storage() {
    let t = setup();
    let (host, mates) = team(&t, 2);
    t.game.coop_start(&host, &mates, &2, &0);
    t.env.as_contract(&t.game.address, || {
        let ttl = t
            .env
            .storage()
            .temporary()
            .get_ttl(&DataKey::CoopRun(host.clone()));
        assert_eq!(ttl, EXPEDITION_TTL);
    });
}

// ------------------------------------------------ cooperativo con fondo

fn funded_team(t: &T, n: usize) -> std::vec::Vec<Address> {
    (0..n).map(|_| player(t)).collect()
}

#[test]
fn coop_multiplier_rewards_difficulty_and_small_teams() {
    // normal dúo: recupera en la 10, no antes
    assert!(coop_multiplier_bps(9, 2, 0) < 10_000);
    assert!(coop_multiplier_bps(10, 2, 0) >= 10_000);
    // difícil: en la 8; pesadilla: en la 7
    assert!(coop_multiplier_bps(7, 2, 1) < 10_000);
    assert!(coop_multiplier_bps(8, 2, 1) >= 10_000);
    assert!(coop_multiplier_bps(6, 2, 2) < 10_000);
    assert!(coop_multiplier_bps(7, 2, 2) >= 10_000);
    // más dificultad, más premio; más equipo, menos por cabeza
    assert!(coop_multiplier_bps(15, 3, 2) > coop_multiplier_bps(15, 3, 1));
    assert!(coop_multiplier_bps(15, 3, 1) > coop_multiplier_bps(15, 3, 0));
    assert!(coop_multiplier_bps(15, 2, 0) > coop_multiplier_bps(15, 4, 0));
    assert_eq!(coop_multiplier_bps(2, 2, 2), 0);
    assert_eq!(coop_multiplier_bps(15, 5, 0), 0);
    assert_eq!(t_preview(), coop_multiplier_bps(12, 3, 1));
}

fn t_preview() -> u32 {
    let t = setup();
    t.game.pot_preview(&12, &3, &1)
}

#[test]
fn pot_collects_stakes_and_starts_when_full() {
    let t = setup();
    let p = funded_team(&t, 3);
    let stake = 2 * FEE;
    let pot = t.game.pot_open(&p[0], &3, &1, &stake);
    assert_eq!(pot.started_at, 0);
    assert_eq!(t.xlm.balance(&p[0]), 98 * FEE);

    t.game.pot_join(&p[1], &p[0]);
    assert_eq!(t.game.get_pot(&p[0]).unwrap().started_at, 0);
    let pot = t.game.pot_join(&p[2], &p[0]);
    assert_eq!(pot.started_at, t.env.ledger().sequence());
    assert_eq!(pot.players.len(), 3);
    assert_eq!(t.xlm.balance(&t.game.address), POOL + 3 * stake);
    assert_eq!(t.game.get_player(&p[2]).total_paid, stake);

    // ya está lleno y arrancado
    let extra = player(&t);
    assert_eq!(t.game.try_pot_join(&extra, &p[0]), Err(Ok(Error::PotFull)));
}

#[test]
fn pot_pays_everyone_the_same() {
    let t = setup();
    let p = funded_team(&t, 2);
    t.game.pot_open(&p[0], &2, &2, &FEE);
    t.game.pot_join(&p[1], &p[0]);
    advance(&t, 15 * MIN_LEDGERS_PER_ROUND);

    // cualquiera del equipo puede repartir
    let res = t.game.pot_settle(&p[1], &p[0], &15, &300);
    let expected = FEE * coop_multiplier_bps(15, 2, 2) as i128 / 10_000;
    assert_eq!(res.each, expected);
    assert!(!res.capped);
    assert_eq!(res.rank, 1);
    for x in &p {
        assert_eq!(t.xlm.balance(x), 99 * FEE + expected);
        assert_eq!(t.game.get_player(x).total_won, expected);
    }
    assert!(t.game.get_pot(&p[0]).is_none());
    let board = t.game.coop_board(&2, &2);
    assert_eq!(board.get_unchecked(0).host, p[0]);
    assert_eq!(board.get_unchecked(0).mates.get_unchecked(0), p[1]);
    // no se puede cobrar dos veces
    assert_eq!(
        t.game.try_pot_settle(&p[0], &p[0], &15, &300),
        Err(Ok(Error::NotInPot))
    );
}

#[test]
fn pot_bad_run_stays_in_the_pool() {
    let t = setup();
    let p = funded_team(&t, 2);
    t.game.pot_open(&p[0], &2, &0, &(5 * FEE));
    t.game.pot_join(&p[1], &p[0]);
    advance(&t, 2 * MIN_LEDGERS_PER_ROUND);
    let res = t.game.pot_settle(&p[0], &p[0], &2, &10);
    assert_eq!(res.each, 0);
    assert_eq!(t.xlm.balance(&t.game.address), POOL + 10 * FEE);
}

#[test]
fn pot_rules_and_anti_cheat() {
    let t = setup();
    let p = funded_team(&t, 3);
    let outsider = player(&t);
    assert_eq!(
        t.game.try_pot_open(&p[0], &2, &0, &(3 * FEE)),
        Err(Ok(Error::InvalidStake))
    );
    assert_eq!(
        t.game.try_pot_open(&p[0], &1, &0, &FEE),
        Err(Ok(Error::InvalidTeam))
    );
    assert_eq!(
        t.game.try_pot_open(&p[0], &2, &3, &FEE),
        Err(Ok(Error::InvalidDifficulty))
    );
    t.game.pot_open(&p[0], &3, &0, &FEE);
    assert_eq!(
        t.game.try_pot_open(&p[0], &3, &0, &FEE),
        Err(Ok(Error::PotInProgress))
    );
    assert_eq!(t.game.try_pot_join(&p[0], &p[0]), Err(Ok(Error::PotFull)));
    t.game.pot_join(&p[1], &p[0]);
    // todavía falta uno
    assert_eq!(
        t.game.try_pot_settle(&p[0], &p[0], &0, &0),
        Err(Ok(Error::PotNotStarted))
    );
    t.game.pot_join(&p[2], &p[0]);
    assert_eq!(
        t.game.try_pot_settle(&outsider, &p[0], &0, &0),
        Err(Ok(Error::NotInPot))
    );
    advance(&t, 3 * MIN_LEDGERS_PER_ROUND);
    assert_eq!(
        t.game.try_pot_settle(&p[0], &p[0], &4, &0),
        Err(Ok(Error::TooFast))
    );
    assert_eq!(
        t.game.try_pot_settle(&p[0], &p[0], &31, &0),
        Err(Ok(Error::InvalidRounds))
    );
    // ya arrancó: no hay vuelta atrás
    assert_eq!(t.game.try_pot_cancel(&p[0]), Err(Ok(Error::PotStarted)));
    assert_eq!(
        t.game.try_pot_leave(&p[1], &p[0]),
        Err(Ok(Error::PotStarted))
    );
    t.game.pot_settle(&p[2], &p[0], &3, &0);
}

#[test]
fn pot_refunds_before_start() {
    let t = setup();
    let p = funded_team(&t, 3);
    t.game.pot_open(&p[0], &3, &1, &(2 * FEE));
    t.game.pot_join(&p[1], &p[0]);
    let pot = t.game.pot_leave(&p[1], &p[0]);
    assert_eq!(pot.players.len(), 1);
    assert_eq!(t.xlm.balance(&p[1]), 100 * FEE);
    assert_eq!(t.game.get_player(&p[1]).total_paid, 0);

    t.game.pot_join(&p[2], &p[0]);
    t.game.pot_cancel(&p[0]);
    assert_eq!(t.xlm.balance(&p[0]), 100 * FEE);
    assert_eq!(t.xlm.balance(&p[2]), 100 * FEE);
    assert!(t.game.get_pot(&p[0]).is_none());
    assert_eq!(t.xlm.balance(&t.game.address), POOL);
}

#[test]
fn pot_payout_is_capped_to_half_the_pool() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let xlm = TokenClient::new(&env, &sac.address());
    let mint = StellarAssetClient::new(&env, &sac.address());
    let id = env.register(Selva, (&admin, &sac.address(), FEE));
    let game = SelvaClient::new(&env, &id);

    let a = Address::generate(&env);
    let b = Address::generate(&env);
    mint.mint(&a, &FEE);
    mint.mint(&b, &FEE);
    game.pot_open(&a, &2, &2, &FEE);
    game.pot_join(&b, &a); // pozo = 2 XLM
    env.ledger()
        .with_mut(|l| l.sequence_number += 30 * MIN_LEDGERS_PER_ROUND);
    let res = game.pot_settle(&a, &a, &30, &0);
    assert!(res.capped);
    assert_eq!(res.each, FEE / 2);
    assert_eq!(xlm.balance(&id), FEE);
}

#[test]
fn pot_lives_half_an_hour_in_temporary_storage() {
    let t = setup();
    let p = funded_team(&t, 2);
    let pot = t.game.pot_open(&p[0], &2, &0, &FEE);
    assert_eq!(pot.expires_at, t.env.ledger().sequence() + EXPEDITION_TTL);
    t.env.as_contract(&t.game.address, || {
        let key = DataKey::CoopPot(p[0].clone());
        assert_eq!(t.env.storage().temporary().get_ttl(&key), EXPEDITION_TTL);
    });
    // unirse no renueva el plazo
    advance(&t, 100);
    t.game.pot_join(&p[1], &p[0]);
    t.env.as_contract(&t.game.address, || {
        let key = DataKey::CoopPot(p[0].clone());
        assert_eq!(
            t.env.storage().temporary().get_ttl(&key),
            EXPEDITION_TTL - 100
        );
    });
}
