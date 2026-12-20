#[cfg(windows)]
mod updates;
#[cfg(windows)]
mod folders;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.manage(folders::Picker::default()).invoke_handler(tauri::generate_handler![
        folders::vault_io, updates::check_update,
        updates::install_update
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("could not launch Grimoire");
}
