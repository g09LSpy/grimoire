use reqwest::{Client, Response};
use semver::Version;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    fs::OpenOptions,
    io::{self, Write},
    os::windows::fs::OpenOptionsExt,
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

const REPO: &str = "g09LSpy/grimoire";
const LIMIT: u64 = 128 * 1024 * 1024;
const NETWORK: &str = "Could not reach GitHub. Check your connection and try again.";
const INVALID: &str = "Could not verify the Windows installer. Nothing was installed.";
const DISK: &str = "Could not stage the installer. Check temporary storage and try again.";
static INSTALLING: AtomicBool = AtomicBool::new(false);

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    digest: Option<String>,
}

struct Update {
    version: Version,
    asset: Asset,
}

fn select(releases: Vec<Release>, current: &Version) -> Option<Update> {
    releases
        .into_iter()
        .filter_map(|release| {
            let version = Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
            if release.draft || &version <= current || !version.build.is_empty() {
                return None;
            }
            let name = format!("Grimoire_{version}_x64-setup.exe");
            let asset = release.assets.into_iter().find(|a| a.name == name)?;
            Some(Update { version, asset })
        })
        .max_by(|a, b| a.version.cmp(&b.version))
}

fn client() -> Result<Client, String> {
    Client::builder()
        .https_only(true)
        .user_agent("Grimoire-Windows-Updater")
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|_| NETWORK.into())
}

async fn get(client: &Client, url: String, timeout: u64) -> Result<Response, String> {
    let response = client
        .get(url)
        .timeout(Duration::from_secs(timeout))
        .send()
        .await
        .map_err(|_| NETWORK)?;
    match response.status().as_u16() {
        200 => Ok(response),
        403 | 429 => Err("GitHub temporarily limited requests. Try again later.".into()),
        _ => Err("GitHub could not provide the release. Try again later.".into()),
    }
}

async fn latest(client: &Client, current: &Version) -> Result<Option<Update>, String> {
    let mut response = get(
        client,
        format!("https://api.github.com/repos/{REPO}/releases?per_page=100"),
        25,
    )
    .await?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| NETWORK)? {
        if bytes.len() + chunk.len() > 8 * 1024 * 1024 {
            return Err("Release list too large.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    let releases =
        serde_json::from_slice(&bytes).map_err(|_| "Could not read the GitHub release list.")?;
    Ok(select(releases, current))
}

#[tauri::command]
pub async fn check_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    Ok(latest(&client()?, &app.package_info().version)
        .await?
        .map(|u| u.version.to_string()))
}

fn verify(mut file: impl io::Read, asset: &Asset) -> Result<(), String> {
    let mut hash = Sha256::new();
    let size = io::copy(&mut file, &mut hash).map_err(|_| DISK)?;
    let digest = format!("sha256:{:x}", hash.finalize());
    if size != asset.size || asset.digest.as_deref() != Some(&digest) {
        return Err(INVALID.into());
    }
    Ok(())
}

async fn launch(current: &Version, requested: &str) -> Result<(), String> {
    let client = client()?;
    // The webview can confirm a version, never provide a URL, command or checksum.
    let update = latest(&client, current)
        .await?
        .filter(|u| u.version.to_string() == requested)
        .ok_or("The available release changed. Check for updates again.")?;
    let asset = update.asset;
    if !(1..=LIMIT).contains(&asset.size) || asset.digest.is_none() {
        return Err(INVALID.into());
    }
    let url = format!(
        "https://github.com/{REPO}/releases/download/v{}/{}",
        update.version, asset.name
    );
    let mut response = get(&client, url, 180).await?;
    let dir = tempfile::Builder::new()
        .prefix("grimoire-")
        .tempdir()
        .map_err(|_| DISK)?;
    let path = dir.path().join("setup.exe");
    let mut output = OpenOptions::new()
        .write(true)
        .create_new(true)
        .share_mode(0)
        .open(&path)
        .map_err(|_| DISK)?;
    let mut remaining = asset.size;
    while let Some(chunk) = response.chunk().await.map_err(|_| NETWORK)? {
        remaining = remaining.checked_sub(chunk.len() as u64).ok_or(INVALID)?;
        output.write_all(&chunk).map_err(|_| DISK)?;
    }
    drop(output);
    if remaining != 0 {
        return Err(INVALID.into());
    }
    // Hold a read-only Windows handle denying writes and deletion through launch.
    let locked = OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&path)
        .map_err(|_| DISK)?;
    verify(&locked, &asset)?;
    Command::new(&path)
        .current_dir(dir.path())
        .spawn()
        .map_err(|_| "Windows could not start the installer.")?;
    // The installer needs this path after the app exits.
    let _ = dir.keep();
    Ok(())
}

#[tauri::command]
pub async fn install_update(app: tauri::AppHandle, version: String) -> Result<(), String> {
    if INSTALLING.swap(true, Ordering::AcqRel) {
        return Err("An update is already in progress.".into());
    }
    if let Err(message) = launch(&app.package_info().version, &version).await {
        INSTALLING.store(false, Ordering::Release);
        return Err(message);
    }
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn release(tag: &str, draft: bool) -> Release {
        Release {
            tag_name: format!("v{tag}"),
            draft,
            assets: vec![Asset {
                name: format!("Grimoire_{tag}_x64-setup.exe"),
                size: 3,
                digest: None,
            }],
        }
    }

    #[test]
    fn only_newer_published_windows_builds() {
        let current = Version::new(0, 2, 0);
        let mut wrong = release("2.0.0", false);
        wrong.assets[0].name = "Grimoire-portable.exe".into();
        assert!(select(
            vec![
                release("0.2.0", false),
                release("0.1.0", false),
                release("1.0.0", true),
                wrong
            ],
            &current
        )
        .is_none());
        let next = select(
            vec![release("0.10.0-alpha.1", false), release("0.9.0", false)],
            &current,
        )
        .unwrap();
        assert_eq!(next.version.to_string(), "0.10.0-alpha.1");
    }

    #[test]
    fn installer_requires_matching_size_and_digest() {
        let mut asset = release("0.3.0", false).assets.remove(0);
        assert!(verify(&b"abc"[..], &asset).is_err());
        asset.digest = Some(format!("sha256:{:x}", Sha256::digest(b"abc")));
        assert!(verify(&b"abc"[..], &asset).is_ok());
        assert!(verify(&b"abd"[..], &asset).is_err());
        asset.size += 1;
        assert!(verify(&b"abc"[..], &asset).is_err());
    }
}
