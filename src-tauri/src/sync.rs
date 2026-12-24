//! Sync between the laptop and the phone: what the page may ask of the connection in `link`. The page itself decides what
//! is sent and what is done with it (src/sync/exchange.ts). The keys of the pair stay here and never reach the page.
use base64::{engine::general_purpose::STANDARD, Engine};
use grimoire_link::{
    addresses, new_code, new_me, seek, Door, How, Me, Peer, Search, Session, PORT,
};
use std::{
    fs,
    net::{IpAddr, Shutdown, TcpStream},
    path::PathBuf,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Manager};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
type Reply<T> = std::result::Result<T, String>;

#[derive(Default)]
pub struct Link {
    door: Mutex<Option<Door>>,
    session: Mutex<Option<Session>>,
    /// The line of the session, to hang up while the session waits for an answer.
    line: Mutex<Option<TcpStream>>,
}

/// Four lines: the key of this device, and of its partner the key, the key to find it with and where it was last.
struct Pair {
    me: Me,
    peer: Option<Peer>,
    address: Option<IpAddr>,
}
fn file(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_local_data_dir()?;
    fs::create_dir_all(&dir)?;
    Ok(dir.join("pair.txt"))
}
fn save(app: &AppHandle, pair: &Pair) -> Result<()> {
    let mut lines = vec![STANDARD.encode(&pair.me.private)];
    if let Some(peer) = &pair.peer {
        lines.extend([STANDARD.encode(&peer.public), STANDARD.encode(&peer.find)]);
        lines.extend(pair.address.map(|a| a.to_string()));
    }
    let (path, half) = (file(app)?, file(app)?.with_extension("tmp"));
    fs::write(&half, lines.join("\n"))?;
    fs::rename(half, path)?;
    Ok(())
}
fn load(app: &AppHandle) -> Result<Pair> {
    let text = fs::read_to_string(file(app)?).unwrap_or_default();
    let mut lines = text.lines();
    let mut key = || {
        lines
            .next()
            .and_then(|line| STANDARD.decode(line).ok())
            .filter(|key| key.len() == 32)
    };
    if let Some(private) = key() {
        let peer = match (key(), key()) {
            (Some(public), Some(find)) => Some(Peer { public, find }),
            _ => None,
        };
        let address = lines.next().and_then(|line| line.parse().ok());
        return Ok(Pair {
            me: Me { private },
            peer,
            address,
        });
    }
    let pair = Pair {
        me: new_me()?,
        peer: None,
        address: None,
    };
    save(app, &pair)?;
    Ok(pair)
}

async fn work<T: Send + 'static>(run: impl FnOnce() -> Result<T> + Send + 'static) -> Reply<T> {
    tauri::async_runtime::spawn_blocking(run)
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

/// Whether there is a partner, and the addresses of this device.
#[tauri::command]
pub async fn sync_status(app: AppHandle) -> Reply<(bool, Vec<String>)> {
    work(move || Ok((load(&app)?.peer.is_some(), addresses()))).await
}

#[tauri::command]
pub async fn sync_code() -> Reply<String> {
    work(new_code).await
}

/// Tries for a while to reach the other device. With a code to pair with it, without to meet the partner again.
#[tauri::command]
pub async fn sync_meet(
    app: AppHandle,
    code: Option<String>,
    address: Option<String>,
    eager: bool,
    thorough: bool,
    milliseconds: u64,
) -> Reply<bool> {
    work(move || {
        let link = app.state::<Link>();
        // One meeting at a time. The pair is read under this lock, so that a meeting cannot bring back one that was broken up.
        let mut door = link.door.lock().map_err(|e| e.to_string())?;
        let mut pair = load(&app)?;
        let how = match (code, &pair.peer) {
            (Some(code), _) => How::Code(code),
            (None, Some(peer)) => How::Known(peer.clone()),
            _ => return Err("Not paired".into()),
        };
        let time = Duration::from_millis(milliseconds.min(10_000));
        let found = if cfg!(target_os = "android") {
            if door.is_none() {
                *door = Some(Door::open(PORT)?);
            }
            door.as_mut()
                .ok_or("Closed")?
                .wait(&pair.me, &how, eager, time)?
        } else {
            let known = match address.as_deref().map(str::trim).filter(|a| !a.is_empty()) {
                Some(text) => Some(
                    text.parse()
                        .map_err(|_| "This is not an address. It looks like 192.168.1.23.")?,
                ),
                None => pair.address,
            };
            seek(
                &pair.me,
                &Search {
                    known,
                    port: PORT,
                    thorough,
                    anyhow: eager,
                    time,
                    how: &how,
                },
            )?
        };
        let Some(session) = found else {
            return Ok(false);
        };
        pair.peer = Some(session.peer.clone());
        pair.address = session.address();
        save(&app, &pair)?;
        *link.line.lock().map_err(|e| e.to_string())? = session.line().ok();
        *link.session.lock().map_err(|e| e.to_string())? = Some(session);
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn sync_send(app: AppHandle, data: String) -> Reply<()> {
    work(move || {
        let link = app.state::<Link>();
        let mut session = link.session.lock().map_err(|e| e.to_string())?;
        session
            .as_mut()
            .ok_or("Not connected")?
            .send(&STANDARD.decode(data)?)
    })
    .await
}

#[tauri::command]
pub async fn sync_receive(app: AppHandle) -> Reply<String> {
    work(move || {
        let link = app.state::<Link>();
        let mut session = link.session.lock().map_err(|e| e.to_string())?;
        Ok(STANDARD.encode(session.as_mut().ok_or("Not connected")?.receive()?))
    })
    .await
}

/// Hang up. With `door` the phone also stops listening.
#[tauri::command]
pub async fn sync_close(app: AppHandle, door: bool) -> Reply<()> {
    work(move || {
        let link = app.state::<Link>();
        if let Some(line) = link.line.lock().map_err(|e| e.to_string())?.take() {
            let _ = line.shutdown(Shutdown::Both);
        }
        *link.session.lock().map_err(|e| e.to_string())? = None;
        if door {
            *link.door.lock().map_err(|e| e.to_string())? = None;
        }
        Ok(())
    })
    .await
}

/// Break up the pair. This device also gets a new key, so the other one cannot come back without a new code.
#[tauri::command]
pub async fn sync_forget(app: AppHandle) -> Reply<()> {
    work(move || {
        let link = app.state::<Link>();
        let _meeting = link.door.lock().map_err(|e| e.to_string())?;
        save(
            &app,
            &Pair {
                me: new_me()?,
                peer: None,
                address: None,
            },
        )
    })
    .await
}
