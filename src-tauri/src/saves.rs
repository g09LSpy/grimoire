//! Android ignores downloads from a web view, so exports are staged here and written where the DM chooses.
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

/// One export at a time.
#[derive(Default)]
pub struct Staging(Mutex<()>);

fn staged(app: &tauri::AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_cache_dir()?;
    fs::create_dir_all(&dir)?;
    Ok(dir.join("export.tmp"))
}

fn add(path: &Path, start: bool, data: &str) -> Result<()> {
    let bytes = STANDARD.decode(data)?;
    let mut file = if start {
        File::create(path)?
    } else {
        File::options().append(true).open(path)?
    };
    file.write_all(&bytes)?;
    Ok(())
}

fn same(mut a: impl Read, mut b: impl Read) -> io::Result<bool> {
    let (mut x, mut y) = (Vec::new(), Vec::new());
    loop {
        x.clear();
        y.clear();
        a.by_ref().take(1 << 20).read_to_end(&mut x)?;
        b.by_ref().take(1 << 20).read_to_end(&mut y)?;
        if x != y {
            return Ok(false);
        }
        if x.is_empty() {
            return Ok(true);
        }
    }
}

fn finish(app: &tauri::AppHandle, name: &str, size: u64) -> Result<bool> {
    let stage = staged(app)?;
    if fs::metadata(&stage)?.len() != size {
        return Err("The export was interrupted. Try again.".into());
    }
    let Some(target) = app.dialog().file().set_file_name(name).blocking_save_file() else {
        fs::remove_file(stage)?;
        return Ok(false);
    };
    let mut write = OpenOptions::new();
    write.write(true).truncate(true).create(true);
    let mut out = app.fs().open(target.clone(), write)?;
    io::copy(&mut File::open(&stage)?, &mut out)?;
    out.flush()?;
    drop(out);
    let mut read = OpenOptions::new();
    read.read(true);
    if !same(File::open(&stage)?, app.fs().open(target, read)?)? {
        return Err("The saved file differs from the export. Choose another place.".into());
    }
    fs::remove_file(stage)?;
    Ok(true)
}

#[tauri::command]
pub async fn save_part(
    app: tauri::AppHandle,
    staging: tauri::State<'_, Staging>,
    start: bool,
    data: String,
) -> std::result::Result<(), String> {
    let _one = staging.0.lock().map_err(|e| e.to_string())?;
    staged(&app)
        .and_then(|path| add(&path, start, &data))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn save_finish(
    app: tauri::AppHandle,
    staging: tauri::State<'_, Staging>,
    name: String,
    size: u64,
) -> std::result::Result<bool, String> {
    let _one = staging.0.lock().map_err(|e| e.to_string())?;
    finish(&app, &name, size).map_err(|e| e.to_string())
}
