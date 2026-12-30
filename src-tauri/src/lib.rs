#[cfg(windows)]
mod updates;
#[cfg(windows)]
mod folders;
#[cfg(windows)]
mod map_folder;
#[cfg(target_os = "android")]
mod saves;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.manage(folders::Picker::default()).invoke_handler(tauri::generate_handler![
        folders::vault_io, map_folder::map_folder, map_folder::lore_folder, updates::check_update,
        updates::install_update
    ]);
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(saves::Staging::default())
        .invoke_handler(tauri::generate_handler![saves::save_part, saves::save_finish]);
    builder
        .run(tauri::generate_context!())
        .expect("could not launch Grimoire");
}
