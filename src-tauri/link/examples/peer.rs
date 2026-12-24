//! Plays the laptop for tests/android.mjs, which steers it with one line per request:
//! `meet <code or -> <milliseconds>`, `send <base64>`, `receive`, `close`. Answers `ok`, `ok <base64>`, `no` or `error …`.
//! Usage: peer <address> [port]
use base64::{engine::general_purpose::STANDARD, Engine};
use grimoire_link::{new_me, seek, How, Me, Peer, Result, Search, Session, PORT};
use std::{io::BufRead, time::Duration};

struct Laptop {
    me: Me,
    peer: Option<Peer>,
    session: Option<Session>,
}

fn answer(line: &str, laptop: &mut Laptop, address: &str, port: u16) -> Result<String> {
    let words: Vec<&str> = line.split_whitespace().collect();
    match words[..] {
        ["meet", code, time] => {
            let how = match (code, &laptop.peer) {
                ("-", Some(peer)) => How::Known(peer.clone()),
                _ => How::Code(code.into()),
            };
            let search = Search {
                known: Some(address.parse()?),
                port,
                thorough: false,
                anyhow: true,
                time: Duration::from_millis(time.parse()?),
                how: &how,
            };
            laptop.session = seek(&laptop.me, &search)?;
            let Some(session) = &laptop.session else {
                return Ok("no".into());
            };
            laptop.peer = Some(session.peer.clone());
            Ok("ok".into())
        }
        ["send", data] => {
            laptop
                .session
                .as_mut()
                .ok_or("Not connected")?
                .send(&STANDARD.decode(data)?)?;
            Ok("ok".into())
        }
        ["receive"] => Ok(format!(
            "ok {}",
            STANDARD.encode(laptop.session.as_mut().ok_or("Not connected")?.receive()?)
        )),
        ["close"] => {
            laptop.session = None;
            Ok("ok".into())
        }
        _ => Err("Unknown request".into()),
    }
}

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().collect();
    let address = args.get(1).ok_or("Give an address")?;
    let port = args.get(2).map_or(Ok(PORT), |p| p.parse())?;
    let mut laptop = Laptop {
        me: new_me()?,
        peer: None,
        session: None,
    };
    for line in std::io::stdin().lock().lines() {
        println!(
            "{}",
            answer(&line?, &mut laptop, address, port).unwrap_or_else(|e| format!("error {e}"))
        );
    }
    Ok(())
}
