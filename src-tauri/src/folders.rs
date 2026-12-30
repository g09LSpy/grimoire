use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Manager;
use tempfile::NamedTempFile;

const DIR: &str = "Grimoire.v1";
// The web view passes a pack as one base64 string, which cannot be longer than 512 MiB.
// The same limit is in src/sync/storage.ts.
const MAX: u64 = 320 * 1024 * 1024;
pub(crate) type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

#[derive(Default)]
pub struct Picker(Mutex<Option<PathBuf>>);

#[derive(Default, Serialize)]
pub struct Info {
    path: String,
    version: u64,
    stamp: String,
    data: Option<String>,
    history: Vec<u64>,
}

fn locked(dir: &Path) -> Result<File> {
    let f = File::options()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(dir.join("writer.lock"))?;
    f.try_lock()
        .map_err(|_| "Another Grimoire process is using this vault.")?;
    Ok(f)
}
pub(crate) fn atomic(path: &Path, bytes: &[u8], replace: bool) -> Result<()> {
    let mut tmp = NamedTempFile::new_in(path.parent().ok_or("Missing parent")?)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    if fs::read(tmp.path())? != bytes {
        return Err("Copy verification failed".into());
    }
    if replace {
        tmp.persist(path)?;
    } else {
        tmp.persist_noclobber(path)?;
    }
    Ok(())
}
fn revisions(dir: &Path) -> Result<Vec<u64>> {
    let mut nums = Vec::new();
    for file in fs::read_dir(dir)? {
        let file = file?;
        let name = file.file_name();
        let Some(name) = name.to_str() else { continue };
        if let Some(n) = name.strip_suffix(".grimoirepack") {
            let version = n.parse::<u64>()?;
            if version == 0 || version.to_string() != n || !file.file_type()?.is_file() {
                return Err("Invalid revision".into());
            }
            nums.push(version);
        }
    }
    nums.sort_unstable_by(|a, b| b.cmp(a));
    Ok(nums)
}
fn inspect(root: &Path, requested: Option<u64>, include: bool) -> Result<Info> {
    let dir = root.join(DIR);
    if !fs::symlink_metadata(&dir)?.file_type().is_dir() {
        return Err("Expected vault directory".into());
    }
    let mut history = revisions(&dir)?;
    let latest = history
        .first()
        .copied()
        .ok_or("Incomplete folder vault. Original storage remains intact.")?;
    let version = requested.unwrap_or(latest);
    if !history.contains(&version) {
        return Err("Snapshot unavailable".into());
    }
    history.remove(0);
    let file = dir.join(format!("{version}.grimoirepack"));
    if fs::metadata(&file)?.len() > MAX {
        return Err("Pack too large".into());
    }
    let bytes = fs::read(file)?;
    let path = root.to_str().ok_or("Unsupported folder name")?.to_owned();
    let stamp = format!("{path}|{version}|{:x}", Sha256::digest(&bytes));
    Ok(Info {
        path,
        version,
        stamp,
        data: include.then(|| STANDARD.encode(bytes)),
        history,
    })
}
fn append(root: &Path, bytes: &[u8], stamp: Option<&str>) -> Result<Info> {
    if bytes.len() as u64 > MAX || !bytes.starts_with(b"PK\x03\x04") {
        return Err("Invalid pack".into());
    }
    let dir = root.join(DIR);
    if stamp.is_none() {
        fs::create_dir(&dir)?;
    }
    let _lock = locked(&dir)?;
    let version = if let Some(token) = stamp {
        let info = inspect(root, None, false)?;
        if token != info.stamp {
            return Err("Vault changed. Reload before saving.".into());
        }
        info.version.checked_add(1).ok_or("Revision overflow")?
    } else {
        1
    };
    atomic(&dir.join(format!("{version}.grimoirepack")), bytes, false)?;
    let result = inspect(root, None, false)?;
    if !result
        .stamp
        .ends_with(&format!("|{version}|{:x}", Sha256::digest(bytes)))
    {
        return Err("Write verification failed".into());
    }
    for old in result.history.iter().skip(20) {
        let _ = fs::remove_file(dir.join(format!("{old}.grimoirepack")));
    }
    Ok(result)
}
fn execute(
    base: &Path,
    picker: &Picker,
    op: &str,
    stamp: &str,
    data: Option<String>,
    candidate: Option<String>,
    version: Option<u64>,
) -> Result<Info> {
    fs::create_dir_all(base)?;
    let _lock = locked(base)?;
    let config = base.join("selected-v1.json");
    let root: Option<PathBuf> = match fs::read(&config) {
        Ok(bytes) => serde_json::from_slice(&bytes)?,
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    let current = match &root {
        Some(p) => inspect(p, None, op == "read")?,
        None => Info::default(),
    };
    if op == "read" {
        return Ok(current);
    }
    if current.stamp != stamp {
        return Err("Storage changed. Reload Grimoire.".into());
    }
    if op == "write" && version != Some(current.version) {
        return Err("Stale revision".into());
    }
    let selected = || root.as_deref().ok_or("No folder selected");
    let payload =
        || -> Result<Vec<u8>> { Ok(STANDARD.decode(data.as_deref().ok_or("Missing pack")?)?) };
    match op {
        "check" => Ok(current),
        "snapshot" => inspect(selected()?, version, true),
        "explore" => {
            std::process::Command::new("explorer.exe")
                .arg(selected()?)
                .spawn()?;
            Ok(current)
        }
        "write" => append(selected()?, &payload()?, Some(stamp)),
        "default" => {
            atomic(&config, b"null", true)?;
            Ok(Info::default())
        }
        "pick" => {
            let mut pending = picker.0.lock().map_err(|_| "Picker unavailable")?;
            *pending = rfd::FileDialog::new()
                .set_title("Choose Grimoire data folder")
                .pick_folder();
            let Some(p) = pending.as_ref() else {
                return Ok(Info::default());
            };
            if p.join(DIR).try_exists()? {
                inspect(p, None, true)
            } else {
                Ok(Info {
                    path: p.to_str().ok_or("Invalid folder name")?.to_owned(),
                    ..Default::default()
                })
            }
        }
        "activate" | "migrate" => {
            let p = picker
                .0
                .lock()
                .map_err(|_| "Picker unavailable")?
                .take()
                .ok_or("Choose a folder first")?;
            let info = if op == "activate" {
                let info = inspect(&p, None, false)?;
                if Some(&info.stamp) != candidate.as_ref() {
                    return Err("Chosen vault changed.".into());
                }
                info
            } else {
                append(&p, &payload()?, None)?
            };
            atomic(&config, &serde_json::to_vec(&p)?, true)?;
            Ok(info)
        }
        _ => Err("Unknown vault operation".into()),
    }
}

#[tauri::command]
pub async fn vault_io(
    app: tauri::AppHandle,
    picker: tauri::State<'_, Picker>,
    op: String,
    stamp: String,
    data: Option<String>,
    candidate: Option<String>,
    version: Option<u64>,
) -> std::result::Result<Info, String> {
    let base = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    execute(&base, &picker, &op, &stamp, data, candidate, version).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restart_restore_rotation_conflicts_and_unavailable_drive() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let root = dir.path();
        let base = root.join("settings");
        let picker = Picker(Mutex::new(Some(root.to_owned())));
        let initial = b"PK\x03\x04test";
        let mut v = execute(
            &base,
            &picker,
            "migrate",
            "",
            Some(STANDARD.encode(initial)),
            None,
            None,
        )?;
        assert_eq!(
            inspect(root, None, true)?.data.unwrap(),
            STANDARD.encode(initial)
        );
        assert!(append(root, initial, None).is_err());
        assert!(append(root, initial, Some("stale")).is_err());
        let lock = locked(&root.join(DIR))?;
        assert!(append(root, initial, Some(&v.stamp)).is_err());
        drop(lock);
        v = append(root, b"PK\x03\x04changed", Some(&v.stamp))?;
        let snapshot = inspect(root, Some(1), true)?;
        v = append(
            root,
            &STANDARD.decode(snapshot.data.unwrap())?,
            Some(&v.stamp),
        )?;
        for _ in 0..21 {
            v = append(root, initial, Some(&v.stamp))?;
        }
        let open = || execute(&base, &Picker::default(), "read", "", None, None, None);
        assert_eq!(open()?.history.len(), 20);
        assert_eq!(open()?.stamp, v.stamp);
        fs::rename(root.join(DIR), root.join("offline"))?;
        assert!(open().is_err());
        Ok(())
    }
}
