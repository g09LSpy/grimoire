//! The connection between the laptop and the phone. It needs no internet, no server and no account: only that the two can
//! reach each other, over Wi-Fi, over the hotspot of the phone or over a USB cable.
//!
//! The phone listens and the laptop looks for it. So Windows never has to let anything in, also not on a public network.
//! - Pairing: SPAKE2 turns the short code into a strong key. Who overhears it learns nothing to guess with, and every guess
//!   takes a new connection. That key goes into a Noise handshake (XXpsk3), in which both learn the lasting key of the other.
//! - Afterwards: a Noise handshake (XX) in which each end refuses anyone but the other one of its pair.
use hmac::{Hmac, KeyInit, Mac};
use sha2::{Digest, Sha256};
use snow::{Builder, HandshakeState, TransportState};
use spake2::{Ed25519Group, Identity, Password, Spake2};
use std::{
    collections::HashSet,
    error::Error,
    io::{self, Read, Write},
    net::{IpAddr, Ipv4Addr, SocketAddr, SocketAddrV4, TcpListener, TcpStream, UdpSocket},
    sync::{
        atomic::{AtomicUsize, Ordering},
        mpsc, Arc,
    },
    thread,
    time::{Duration, Instant},
};

pub type Result<T> = std::result::Result<T, Box<dyn Error + Send + Sync>>;
/// Both the port on which the phone listens, and the one on which it answers who looks for it.
pub const PORT: u16 = 47621;
/// The largest frame. Longer messages are cut up by the caller.
pub const FRAME: usize = 1 << 20;
const PACKET: usize = 65535;
const PLAIN: usize = PACKET - 16;
const HANDSHAKE: Duration = Duration::from_secs(5);
/// One end may be busy comparing two campaigns before it answers.
const PATIENCE: Duration = Duration::from_secs(180);
/// What an error says when the two have different codes.
pub const WRONG: &str = "code";
/// More strangers than this at the same time are sent away.
const GUESTS: usize = 24;
const PAIR: &str = "Noise_XXpsk3_25519_ChaChaPoly_SHA256";
const MEET: &str = "Noise_XX_25519_ChaChaPoly_SHA256";

/// The lasting key of this device.
#[derive(Clone)]
pub struct Me {
    pub private: Vec<u8>,
}
/// What a device keeps of the one that it is paired with.
#[derive(Clone, Debug, PartialEq)]
pub struct Peer {
    pub public: Vec<u8>,
    /// Lets the pair recognise each other on a shared network, while others learn nothing.
    pub find: Vec<u8>,
}
/// How the two meet: for the first time with a code, or as a pair.
#[derive(Clone, PartialEq)]
pub enum How {
    Code(String),
    Known(Peer),
}
pub struct Session {
    stream: TcpStream,
    noise: TransportState,
    pub peer: Peer,
}

pub fn random<const N: usize>() -> Result<[u8; N]> {
    let mut out = [0; N];
    getrandom::fill(&mut out).map_err(|e| e.to_string())?;
    Ok(out)
}
pub fn new_me() -> Result<Me> {
    Ok(Me {
        private: Builder::new(MEET.parse()?).generate_keypair()?.private,
    })
}
/// Eight digits, all equally likely.
pub fn new_code() -> Result<String> {
    loop {
        let n = u32::from_le_bytes(random()?);
        if n < 4_200_000_000 {
            return Ok(format!("{:08}", n % 100_000_000));
        }
    }
}

fn send_packet(stream: &mut TcpStream, data: &[u8]) -> io::Result<()> {
    let mut out = Vec::with_capacity(data.len() + 2);
    out.extend((data.len() as u16).to_be_bytes());
    out.extend(data);
    stream.write_all(&out)
}
fn read_packet(stream: &mut TcpStream) -> io::Result<Vec<u8>> {
    let mut size = [0; 2];
    stream.read_exact(&mut size)?;
    let mut data = vec![0; u16::from_be_bytes(size) as usize];
    stream.read_exact(&mut data)?;
    Ok(data)
}

/// Before the other end is known, all of its packets together get this much time, and each is small. Otherwise a stranger
/// could keep the phone busy by sending one byte now and then.
struct Greeting<'a> {
    stream: &'a mut TcpStream,
    end: Instant,
}
impl Greeting<'_> {
    fn fill(&mut self, mut to: &mut [u8]) -> io::Result<()> {
        while !to.is_empty() {
            let left = self.end.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Err(io::ErrorKind::TimedOut.into());
            }
            self.stream.set_read_timeout(Some(left))?;
            match self.stream.read(to) {
                Ok(0) => return Err(io::ErrorKind::UnexpectedEof.into()),
                Ok(n) => to = &mut to[n..],
                Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
                Err(e) => return Err(e),
            }
        }
        Ok(())
    }
    fn read(&mut self) -> io::Result<Vec<u8>> {
        let mut size = [0; 2];
        self.fill(&mut size)?;
        let size = u16::from_be_bytes(size) as usize;
        if size > 512 {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let mut data = vec![0; size];
        self.fill(&mut data)?;
        Ok(data)
    }
    fn send(&mut self, data: &[u8]) -> io::Result<()> {
        send_packet(self.stream, data)
    }
}

/// Both must have typed the same code to arrive at the same key. Nothing here tells whether they did: the handshake does.
fn key_from_code(line: &mut Greeting, code: &str, laptop: bool) -> Result<[u8; 32]> {
    let secret = Password::new(code.as_bytes());
    let (one, two) = (Identity::new(b"laptop"), Identity::new(b"phone"));
    let (state, mine) = if laptop {
        Spake2::<Ed25519Group>::start_a(&secret, &one, &two)
    } else {
        Spake2::<Ed25519Group>::start_b(&secret, &one, &two)
    };
    line.send(&mine)?;
    let key = state.finish(&line.read()?).map_err(|e| format!("{e:?}"))?;
    Ok(Sha256::digest(key).into())
}

/// Three messages, the first and last by the laptop. The key from the code takes part in the last one, so only there it
/// shows whether the codes are the same. The laptop learns it from the answer to that.
fn shake(
    line: &mut Greeting,
    mut noise: HandshakeState,
    laptop: bool,
    coded: bool,
) -> Result<HandshakeState> {
    let mut buffer = vec![0; 1024];
    for turn in 0..3 {
        if laptop == (turn != 1) {
            let n = noise.write_message(&[], &mut buffer)?;
            line.send(&buffer[..n])?;
        } else {
            let packet = line.read()?;
            let read = noise.read_message(&packet, &mut buffer);
            if read.is_err() && coded && turn == 2 {
                return Err(WRONG.into());
            }
            read?;
        }
    }
    Ok(noise)
}

/// Agree on a session over an open connection. Fails with a stranger, and with another code.
fn greet(mut stream: TcpStream, me: &Me, how: &How, laptop: bool) -> Result<Session> {
    stream.set_nodelay(true)?;
    stream.set_write_timeout(Some(HANDSHAKE))?;
    let coded = matches!(how, How::Code(_));
    let mut line = Greeting {
        stream: &mut stream,
        end: Instant::now() + HANDSHAKE,
    };
    let key;
    let kind = if coded { PAIR } else { MEET };
    let mut builder = Builder::new(kind.parse()?).local_private_key(&me.private)?;
    if let How::Code(code) = how {
        key = key_from_code(&mut line, code, laptop)?;
        builder = builder.psk(3, &key)?;
    }
    let noise = if laptop {
        builder.build_initiator()?
    } else {
        builder.build_responder()?
    };
    let noise = shake(&mut line, noise, laptop, coded)?;
    let public = noise.get_remote_static().ok_or("No key")?.to_vec();
    let find = match how {
        How::Known(peer) if peer.public != public => return Err("Another device".into()),
        How::Known(peer) => peer.find.clone(),
        How::Code(_) => random::<32>()?.to_vec(),
    };
    // Whoever is here has shown its key, or the code.
    stream.set_read_timeout(Some(HANDSHAKE))?;
    let mut session = Session {
        stream,
        noise: noise.into_transport_mode()?,
        peer: Peer { public, find },
    };
    // The laptop speaks last in the handshake, so it does not know yet whether the phone accepted. Now both do. A new pair
    // takes the key of the laptop to find each other with.
    if laptop {
        let find = session.peer.find.clone();
        // A phone with another code hangs up here, before or after it hears this.
        let sent = session.send(if coded { &find } else { b"hello" });
        let heard = sent.and_then(|()| session.receive());
        if heard.is_err() && coded {
            return Err(WRONG.into());
        }
        if heard? != b"hello" {
            return Err("No answer".into());
        }
    } else {
        let first = session.receive()?;
        if coded {
            session.peer.find = first;
        }
        session.send(b"hello")?;
    }
    session.stream.set_read_timeout(Some(PATIENCE))?;
    session.stream.set_write_timeout(Some(PATIENCE))?;
    Ok(session)
}

impl Session {
    pub fn send(&mut self, data: &[u8]) -> Result<()> {
        if data.len() > FRAME {
            return Err("Frame too long".into());
        }
        let mut buffer = vec![0; PACKET];
        let mut parts: Vec<&[u8]> = vec![];
        let size = (data.len() as u32).to_be_bytes();
        parts.push(&size);
        parts.extend(data.chunks(PLAIN));
        for part in parts {
            let n = self.noise.write_message(part, &mut buffer)?;
            send_packet(&mut self.stream, &buffer[..n])?;
        }
        Ok(())
    }
    fn part(&mut self, buffer: &mut [u8]) -> Result<usize> {
        let packet = read_packet(&mut self.stream)?;
        Ok(self.noise.read_message(&packet, buffer)?)
    }
    pub fn receive(&mut self) -> Result<Vec<u8>> {
        let mut buffer = vec![0; PACKET];
        if self.part(&mut buffer)? != 4 {
            return Err("Unreadable frame".into());
        }
        let size = u32::from_be_bytes(buffer[..4].try_into()?) as usize;
        if size > FRAME {
            return Err("Frame too long".into());
        }
        let mut data = Vec::with_capacity(size);
        while data.len() < size {
            let n = self.part(&mut buffer)?;
            if n == 0 || data.len() + n > size {
                return Err("Unreadable frame".into());
            }
            data.extend(&buffer[..n]);
        }
        Ok(data)
    }
    /// To break off a session while something still waits for the other end.
    pub fn line(&self) -> io::Result<TcpStream> {
        self.stream.try_clone()
    }
    /// Where the other end is, to look there first next time.
    pub fn address(&self) -> Option<IpAddr> {
        self.stream.peer_addr().ok().map(|a| a.ip())
    }
}

// Being found. A call holds a random number, and a proof made with it that only the pair can make and check. While pairing
// there is nothing to prove yet, so any phone that waits for a code answers.
const CALL: &[u8; 9] = b"grimoire?";
const HERE: &[u8; 9] = b"grimoire!";
fn proof(how: &How, nonce: &[u8], word: &[u8]) -> [u8; 32] {
    match how {
        How::Code(_) => [0; 32],
        How::Known(peer) => {
            let mut mac =
                <Hmac<Sha256> as KeyInit>::new_from_slice(&peer.find).expect("any length");
            mac.update(word);
            mac.update(nonce);
            mac.finalize().into_bytes().into()
        }
    }
}
fn right(how: &How, nonce: &[u8], word: &[u8], given: &[u8]) -> bool {
    proof(how, nonce, word)
        .iter()
        .zip(given)
        .fold(0, |all, (a, b)| all | (a ^ b))
        == 0
}

fn private(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => ip.is_private() || ip.is_link_local() || ip.is_loopback(),
        IpAddr::V6(_) => false,
    }
}
/// The addresses of this device on local networks, with their masks.
fn networks() -> Vec<(Ipv4Addr, Ipv4Addr)> {
    let all = if_addrs::get_if_addrs().unwrap_or_default();
    all.into_iter()
        .filter_map(|i| match i.addr {
            if_addrs::IfAddr::V4(a) if !a.ip.is_loopback() && private(&IpAddr::V4(a.ip)) => {
                Some((a.ip, a.netmask))
            }
            _ => None,
        })
        .collect()
}
pub fn addresses() -> Vec<String> {
    networks().iter().map(|(ip, _)| ip.to_string()).collect()
}

type Greeted = Result<Session>;
/// The phone: waits for the laptop. Kept between two calls, so that it can be found all the time.
pub struct Door {
    tcp: TcpListener,
    udp: Option<UdpSocket>,
    /// Whom it expects, and what came of those who were greeted. Each is greeted apart, so that none holds up another.
    expects: Option<How>,
    greeted: (mpsc::Sender<Greeted>, mpsc::Receiver<Greeted>),
    guests: Arc<AtomicUsize>,
}
impl Door {
    pub fn open(port: u16) -> Result<Door> {
        let tcp = TcpListener::bind((Ipv4Addr::UNSPECIFIED, port))
            .map_err(|e| format!("Another app uses this connection. {e}"))?;
        tcp.set_nonblocking(true)?;
        // Without it the laptop still finds the phone, only later.
        let udp = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, tcp.local_addr()?.port())).ok();
        if let Some(udp) = &udp {
            udp.set_nonblocking(true)?;
        }
        Ok(Door {
            tcp,
            udp,
            expects: None,
            greeted: mpsc::channel(),
            guests: Arc::default(),
        })
    }
    pub fn port(&self) -> u16 {
        self.tcp.local_addr().map(|a| a.port()).unwrap_or(PORT)
    }
    /// `eager` tells the laptop that the phone would like to sync now.
    fn answer(&self, how: &How, eager: bool) {
        let Some(udp) = &self.udp else { return };
        let mut data = [0; 64];
        while let Ok((n, from)) = udp.recv_from(&mut data) {
            if n != 57
                || &data[..9] != CALL
                || !private(&from.ip())
                || !right(how, &data[9..25], CALL, &data[25..57])
            {
                continue;
            }
            let word: &[u8] = if eager { b"now" } else { b"here" };
            let out = [
                &HERE[..],
                &data[9..25],
                &[eager as u8],
                &proof(how, &data[9..25], word),
            ]
            .concat();
            let _ = udp.send_to(&out, from);
        }
    }
    pub fn wait(
        &mut self,
        me: &Me,
        how: &How,
        eager: bool,
        time: Duration,
    ) -> Result<Option<Session>> {
        if self.expects.as_ref() != Some(how) {
            // Whoever was greeted with an earlier code no longer counts.
            self.greeted = mpsc::channel();
            self.expects = Some(how.clone());
        }
        let end = Instant::now() + time;
        loop {
            self.answer(how, eager);
            match self.greeted.1.try_recv() {
                Ok(Ok(session)) => return Ok(Some(session)),
                Ok(Err(e)) if e.to_string() == WRONG => return Err(e),
                _ => {}
            }
            match self.tcp.accept() {
                Ok((stream, from)) if private(&from.ip()) => self.greet_apart(stream, me, how)?,
                Ok(_) => {}
                Err(_) => thread::sleep(Duration::from_millis(40)),
            }
            if Instant::now() > end {
                return Ok(None);
            }
        }
    }
    fn greet_apart(&self, stream: TcpStream, me: &Me, how: &How) -> Result<()> {
        if self.guests.fetch_add(1, Ordering::SeqCst) >= GUESTS {
            self.guests.fetch_sub(1, Ordering::SeqCst);
            return Ok(());
        }
        let (me, how) = (me.clone(), how.clone());
        let (done, guests) = (self.greeted.0.clone(), self.guests.clone());
        thread::spawn(move || {
            let result = match stream.set_nonblocking(false) {
                Ok(()) => greet(stream, &me, &how, false),
                Err(e) => Err(e.into()),
            };
            guests.fetch_sub(1, Ordering::SeqCst);
            let _ = done.send(result);
        });
        Ok(())
    }
}

/// Where the laptop looks. `known` comes first. A `thorough` search also tries every address of the network, for networks
/// that do not pass calls on.
pub struct Search<'a> {
    pub known: Option<IpAddr>,
    pub port: u16,
    pub thorough: bool,
    /// Also go to a phone that is there, but did not ask to sync.
    pub anyhow: bool,
    pub time: Duration,
    pub how: &'a How,
}

fn call(search: &Search) -> Result<Vec<(SocketAddr, bool)>> {
    let nonce: [u8; 16] = random()?;
    let out = [&CALL[..], &nonce, &proof(search.how, &nonce, CALL)].concat();
    let mut sockets = vec![];
    for (ip, mask) in networks() {
        let Ok(udp) = UdpSocket::bind((ip, 0)) else {
            continue;
        };
        let all = Ipv4Addr::from(u32::from(ip) | !u32::from(mask));
        if udp.set_broadcast(true).is_err() || udp.set_nonblocking(true).is_err() {
            continue;
        }
        for to in [all, Ipv4Addr::BROADCAST] {
            let _ = udp.send_to(&out, (to, search.port));
        }
        sockets.push(udp);
    }
    if let Some(ip) = search.known {
        let udp = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?;
        udp.set_nonblocking(true)?;
        let _ = udp.send_to(&out, (ip, search.port));
        sockets.push(udp);
    }
    let (end, mut found, mut data) = (Instant::now() + search.time, vec![], [0; 80]);
    while Instant::now() < end && found.is_empty() {
        for udp in &sockets {
            while let Ok((n, from)) = udp.recv_from(&mut data) {
                let eager = data[25] == 1;
                let word: &[u8] = if eager { b"now" } else { b"here" };
                if n == 58
                    && &data[..9] == HERE
                    && data[9..25] == nonce
                    && private(&from.ip())
                    && right(search.how, &nonce, word, &data[26..58])
                {
                    found.push((SocketAddr::new(from.ip(), search.port), eager));
                }
            }
        }
        thread::sleep(Duration::from_millis(20));
    }
    Ok(found)
}

/// Every address beside this device, at most the 254 nearest, all tried at once.
fn sweep(port: u16) -> Vec<SocketAddr> {
    let (send, receive) = mpsc::channel();
    let mut own = HashSet::new();
    for (ip, _) in networks() {
        own.insert(ip);
        let [a, b, c, _] = ip.octets();
        for d in 1..255 {
            let (send, to) = (send.clone(), Ipv4Addr::new(a, b, c, d));
            if to == ip {
                continue;
            }
            let _ = thread::Builder::new().stack_size(64 << 10).spawn(move || {
                let to = SocketAddr::V4(SocketAddrV4::new(to, port));
                if TcpStream::connect_timeout(&to, Duration::from_millis(1200)).is_ok() {
                    let _ = send.send(to);
                }
            });
        }
    }
    drop(send);
    receive.into_iter().collect()
}

/// The laptop: looks for the phone and opens a session with it.
pub fn seek(me: &Me, search: &Search) -> Result<Option<Session>> {
    let mut found = call(search)?;
    found.retain(|(_, eager)| *eager || search.anyhow);
    let mut to: Vec<SocketAddr> = found.into_iter().map(|(a, _)| a).collect();
    if to.is_empty() && search.anyhow {
        to.extend(search.known.map(|ip| SocketAddr::new(ip, search.port)));
    }
    if to.is_empty() && search.thorough {
        to = sweep(search.port);
    }
    let mut wrong = false;
    for address in to {
        let Ok(stream) = TcpStream::connect_timeout(&address, Duration::from_millis(1500)) else {
            continue;
        };
        match greet(stream, me, search.how, true) {
            Ok(session) => return Ok(Some(session)),
            Err(e) => wrong |= e.to_string() == WRONG,
        }
    }
    if wrong {
        return Err(WRONG.into());
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn meet(
        phone: (Me, How),
        laptop: (Me, How),
    ) -> (Result<Option<Session>>, Result<Option<Session>>) {
        let mut door = Door::open(0).unwrap();
        let port = door.port();
        let there =
            thread::spawn(move || door.wait(&phone.0, &phone.1, true, Duration::from_secs(3)));
        let here = seek(
            &laptop.0,
            &Search {
                known: Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
                port,
                thorough: false,
                anyhow: true,
                time: Duration::from_millis(600),
                how: &laptop.1,
            },
        );
        (there.join().unwrap(), here)
    }
    fn code(s: &str) -> How {
        How::Code(s.into())
    }

    #[test]
    fn pairs_with_the_code_and_meets_again_without() {
        let (phone, laptop) = (new_me().unwrap(), new_me().unwrap());
        let (there, here) = meet(
            (phone.clone(), code("12345678")),
            (laptop.clone(), code("12345678")),
        );
        let (mut there, mut here) = (there.unwrap().unwrap(), here.unwrap().unwrap());
        assert_eq!(there.peer.find, here.peer.find);
        let big: Vec<u8> = (0..FRAME).map(|i| (i % 251) as u8).collect();
        let copy = big.clone();
        let echo = thread::spawn(move || {
            let got = there.receive().unwrap();
            there.send(&got).unwrap();
            there.send(b"").unwrap();
            there
        });
        here.send(&big).unwrap();
        assert!(here.receive().unwrap() == copy);
        assert_eq!(here.receive().unwrap(), b"");
        assert!(here.send(&vec![0; FRAME + 1]).is_err());
        let there = echo.join().unwrap();

        let (known_laptop, known_phone) = (
            How::Known(there.peer.clone()),
            How::Known(here.peer.clone()),
        );
        let (a, b) = meet(
            (phone.clone(), known_laptop.clone()),
            (laptop, known_phone.clone()),
        );
        assert!(a.unwrap().is_some() && b.unwrap().is_some());
        // Somebody else on the same network, even one who knows how the pair finds each other.
        let (a, b) = meet((phone, known_laptop), (new_me().unwrap(), known_phone));
        assert!(a.unwrap().is_none() && b.unwrap().is_none());
    }

    #[test]
    fn another_code_does_not_pair() {
        let (a, b) = meet(
            (new_me().unwrap(), code("12345678")),
            (new_me().unwrap(), code("12345679")),
        );
        assert_eq!(a.err().unwrap().to_string(), "code");
        assert_eq!(b.err().unwrap().to_string(), "code");
    }

    #[test]
    fn strangers_do_not_hold_up_the_phone() {
        let (phone, laptop) = (new_me().unwrap(), new_me().unwrap());
        let mut door = Door::open(0).unwrap();
        let port = door.port();
        let mut slow = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
        let mut junk = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
        junk.write_all(&[0xff; 4000]).unwrap();
        slow.write_all(&[0, 33, 1]).unwrap();
        let start = Instant::now();
        let there = thread::spawn(move || {
            let how = code("12345678");
            assert!(door
                .wait(&phone, &how, true, Duration::from_millis(300))
                .unwrap()
                .is_none());
            door.wait(&phone, &how, true, Duration::from_secs(3))
                .unwrap()
                .is_some()
        });
        thread::sleep(Duration::from_millis(500));
        let how = code("12345678");
        let search = Search {
            known: Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
            port,
            thorough: false,
            anyhow: true,
            time: Duration::from_millis(300),
            how: &how,
        };
        assert!(seek(&laptop, &search).unwrap().is_some());
        assert!(there.join().unwrap());
        assert!(start.elapsed() < Duration::from_secs(3));
        // The slow one is sent away, however patiently it goes on.
        let mut quick = slow.try_clone().unwrap();
        thread::spawn(move || {
            while quick.write_all(&[1]).is_ok() {
                thread::sleep(Duration::from_millis(700));
            }
        });
        slow.set_read_timeout(Some(Duration::from_secs(9))).unwrap();
        let _ = slow.read_to_end(&mut vec![]);
        assert!(start.elapsed() < Duration::from_secs(8));
    }

    #[test]
    fn a_code_has_eight_digits() {
        for _ in 0..50 {
            let code = new_code().unwrap();
            assert!(code.len() == 8 && code.bytes().all(|b| b.is_ascii_digit()));
        }
    }

    #[test]
    fn calls_of_strangers_are_not_answered() {
        let peer = |n| {
            How::Known(Peer {
                public: vec![n; 32],
                find: vec![n; 32],
            })
        };
        let ask = |phone: How, laptop: How, eager| {
            let mut door = Door::open(0).unwrap();
            let port = door.port();
            let there = thread::spawn(move || {
                door.wait(
                    &new_me().unwrap(),
                    &phone,
                    eager,
                    Duration::from_millis(500),
                )
            });
            let search = Search {
                known: Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
                port,
                thorough: false,
                anyhow: false,
                time: Duration::from_millis(300),
                how: &laptop,
            };
            let found = call(&search).unwrap();
            let _ = there.join();
            found.first().map(|f| f.1)
        };
        assert_eq!(ask(peer(1), peer(1), true), Some(true));
        assert_eq!(ask(peer(1), peer(1), false), Some(false));
        assert_eq!(ask(peer(1), peer(2), true), None);
        assert_eq!(ask(peer(1), code("1"), true), None);
    }
}
