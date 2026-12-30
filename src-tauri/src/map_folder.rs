//! The folders that a DM keeps map files and lore in. Grimoire only ever reads them.
use crate::folders::{atomic, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use std::{
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use tauri::Manager;

/// What kind of folder it is. Each kind is linked on its own.
struct Kind {
    config: &'static str,
    prompt: &'static str,
    endings: &'static [&'static str],
    /// Files in folders inside it count too, with a name such as `places/inn.md`.
    deep: bool,
}
const MAPS: Kind = Kind {
    config: "map-folder-v1.json",
    prompt: "Choose the folder with your map files",
    endings: &[".grimoiremap", ".grimoiremaps"],
    deep: false,
};
const LORE: Kind = Kind {
    config: "lore-folder-v1.json",
    prompt: "Choose the folder with your lore",
    endings: &[".md"],
    deep: true,
};
// Someone can choose a whole disk by accident.
const MANY: usize = 5000;
// The same limit is in src/features/maps/bundle.ts.
const MAX: u64 = 64 * 1024 * 1024;

#[derive(Default, Serialize)]
pub struct MapFolder {
    path: String,
    missing: bool,
    files: Vec<MapFile>,
    data: Option<String>,
}

#[derive(Serialize)]
pub struct MapFile {
    name: String,
    size: u64,
    modified: u64,
}

/// Regular files of this kind. Links, junctions and hidden folders are left out.
fn files(root: &Path, kind: &Kind) -> Result<Vec<MapFile>> {
    let mut found = Vec::new();
    collect(root, "", kind, &mut found)?;
    found.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(found)
}

fn collect(folder: &Path, prefix: &str, kind: &Kind, found: &mut Vec<MapFile>) -> Result<()> {
    for item in fs::read_dir(folder)? {
        let item = item?;
        let name = item.file_name();
        let Some(name) = name.to_str() else { continue };
        let lower = name.to_lowercase();
        let wanted = kind.endings.iter().any(|end| lower.ends_with(end));
        if !wanted && !kind.deep {
            continue;
        }
        // A file that git replaces right now can be gone already. The next check sees it.
        let Ok(meta) = fs::symlink_metadata(item.path()) else {
            continue;
        };
        if kind.deep && meta.is_dir() && !name.starts_with('.') && name != "node_modules" {
            collect(&item.path(), &format!("{prefix}{name}/"), kind, found)?;
        }
        if !wanted || !meta.file_type().is_file() {
            continue;
        }
        if found.len() == MANY {
            return Err("Too many files. Choose a smaller folder".into());
        }
        let modified = meta
            .modified()?
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_millis() as u64);
        found.push(MapFile {
            name: format!("{prefix}{name}"),
            size: meta.len(),
            modified,
        });
    }
    Ok(())
}

fn list(root: &Path, kind: &Kind) -> Result<MapFolder> {
    let missing = !root.is_dir();
    Ok(MapFolder {
        path: root.to_str().ok_or("Unsupported folder name")?.to_owned(),
        missing,
        files: if missing {
            Vec::new()
        } else {
            files(root, kind)?
        },
        data: None,
    })
}

/// Only a name that the list shows can be read, so no name leads out of the folder.
fn read(root: &Path, name: &str, kind: &Kind) -> Result<MapFolder> {
    if !files(root, kind)?.iter().any(|f| f.name == name) {
        return Err("No such file in the folder".into());
    }
    let mut bytes = Vec::new();
    File::open(root.join(name))?
        .take(MAX + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX {
        return Err("File too large".into());
    }
    Ok(MapFolder {
        data: Some(STANDARD.encode(bytes)),
        ..Default::default()
    })
}

fn execute(
    base: &Path,
    kind: &Kind,
    op: &str,
    name: Option<&str>,
    pick: impl FnOnce() -> Option<PathBuf>,
) -> Result<MapFolder> {
    let config = base.join(kind.config);
    let root: Option<PathBuf> = match fs::read(&config) {
        Ok(bytes) => serde_json::from_slice(&bytes)?,
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    match op {
        "list" => root.map_or_else(|| Ok(MapFolder::default()), |p| list(&p, kind)),
        "read" => read(
            root.as_deref().ok_or("No linked folder")?,
            name.ok_or("Missing file name")?,
            kind,
        ),
        "pick" => {
            let Some(chosen) = pick() else {
                return Ok(MapFolder::default());
            };
            let info = list(&chosen, kind)?;
            fs::create_dir_all(base)?;
            atomic(&config, &serde_json::to_vec(&chosen)?, true)?;
            Ok(info)
        }
        "unlink" => {
            fs::create_dir_all(base)?;
            atomic(&config, b"null", true)?;
            Ok(MapFolder::default())
        }
        _ => Err("Unknown folder operation".into()),
    }
}

#[tauri::command]
pub async fn map_folder(
    app: tauri::AppHandle,
    op: String,
    name: Option<String>,
) -> std::result::Result<MapFolder, String> {
    run(app, &MAPS, op, name)
}

#[tauri::command]
pub async fn lore_folder(
    app: tauri::AppHandle,
    op: String,
    name: Option<String>,
) -> std::result::Result<MapFolder, String> {
    run(app, &LORE, op, name)
}

fn run(
    app: tauri::AppHandle,
    kind: &Kind,
    op: String,
    name: Option<String>,
) -> std::result::Result<MapFolder, String> {
    let base = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    execute(&base, kind, &op, name.as_deref(), || {
        rfd::FileDialog::new().set_title(kind.prompt).pick_folder()
    })
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn link_list_read_unlink_and_nothing_outside() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let base = dir.path().join("settings");
        let root = dir.path().join("maps");
        fs::create_dir_all(root.join("folder.grimoiremap"))?;
        fs::write(root.join("b.grimoiremaps"), b"two")?;
        fs::write(root.join("A.GrimoireMap"), b"one")?;
        fs::write(root.join("notes.txt"), b"no")?;
        fs::write(dir.path().join("outside.grimoiremap"), b"no")?;
        let run = |op: &str, name: Option<&str>| execute(&base, &MAPS, op, name, || None);
        assert_eq!(run("list", None)?.path, "");
        assert!(run("read", Some("b.grimoiremaps")).is_err());
        assert_eq!(run("pick", None)?.path, "");
        assert_eq!(run("list", None)?.path, "");
        execute(&base, &MAPS, "pick", None, || Some(root.clone()))?;
        let info = run("list", None)?;
        assert_eq!(info.path, root.to_str().unwrap());
        assert!(!info.missing && info.files.iter().all(|f| f.size == 3 && f.modified > 0));
        let names: Vec<_> = info.files.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["A.GrimoireMap", "b.grimoiremaps"]);
        let data = run("read", Some("b.grimoiremaps"))?.data.unwrap();
        assert_eq!(STANDARD.decode(data)?, b"two");
        let absolute = root.join("b.grimoiremaps");
        for name in [
            "../outside.grimoiremap",
            "..\\outside.grimoiremap",
            "./b.grimoiremaps",
            "b.grimoiremaps:stream.grimoiremap",
            "folder.grimoiremap",
            "notes.txt",
            "",
            absolute.to_str().unwrap(),
        ] {
            assert!(run("read", Some(name)).is_err(), "{name}");
        }
        assert!(run("read", None).is_err());
        assert!(run("write", None).is_err());
        let big = File::create(root.join("big.grimoiremap"))?;
        big.set_len(MAX + 1)?;
        assert!(run("read", Some("big.grimoiremap")).is_err());
        drop(big);
        // Making a link needs a right that not every account has.
        #[cfg(windows)]
        if std::os::windows::fs::symlink_file(
            dir.path().join("outside.grimoiremap"),
            root.join("link.grimoiremap"),
        )
        .is_ok()
        {
            assert!(run("read", Some("link.grimoiremap")).is_err());
        }
        fs::rename(&root, dir.path().join("away"))?;
        let gone = run("list", None)?;
        assert!(gone.missing && gone.files.is_empty() && !gone.path.is_empty());
        assert!(run("read", Some("b.grimoiremaps")).is_err());
        run("unlink", None)?;
        assert_eq!(run("list", None)?.path, "");
        assert!(dir.path().join("away").join("b.grimoiremaps").exists());
        Ok(())
    }

    #[test]
    fn lore_is_found_in_folders_and_nothing_outside() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let base = dir.path().join("settings");
        let root = dir.path().join("lore");
        for folder in ["places/deep", ".git", "node_modules"] {
            fs::create_dir_all(root.join(folder))?;
            fs::write(root.join(folder).join("x.md"), b"text")?;
        }
        fs::write(root.join("Top.MD"), b"top")?;
        fs::write(root.join("a.grimoiremap"), b"no")?;
        fs::write(dir.path().join("outside.md"), b"no")?;
        let info = execute(&base, &LORE, "pick", None, || Some(root.clone()))?;
        let names: Vec<_> = info.files.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["Top.MD", "places/deep/x.md"]);
        let run = |name: &str| execute(&base, &LORE, "read", Some(name), || None);
        assert_eq!(
            STANDARD.decode(run("places/deep/x.md")?.data.unwrap())?,
            b"text"
        );
        for name in [
            "../outside.md",
            "places/../../outside.md",
            "places\\deep\\x.md",
            ".git/x.md",
            "a.grimoiremap",
        ] {
            assert!(run(name).is_err(), "{name}");
        }
        // The map folder is linked on its own.
        assert_eq!(execute(&base, &MAPS, "list", None, || None)?.path, "");
        Ok(())
    }
}
