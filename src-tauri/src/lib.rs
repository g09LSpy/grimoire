#[cfg(windows)]
mod updates;
#[cfg(windows)]
mod folders;
#[cfg(target_os = "android")]
mod saves;
#[cfg(any(windows, target_os = "android"))]
mod sync;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.manage(folders::Picker::default()).manage(sync::Link::default()).invoke_handler(tauri::generate_handler![
        folders::vault_io, updates::check_update,
        updates::install_update,
        sync::sync_status, sync::sync_code, sync::sync_meet, sync::sync_send, sync::sync_receive, sync::sync_close,
        sync::sync_forget
    ]);
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(saves::Staging::default())
        .manage(sync::Link::default())
        .invoke_handler(tauri::generate_handler![
            saves::save_part, saves::save_finish, sync::sync_status, sync::sync_code, sync::sync_meet, sync::sync_send,
            sync::sync_receive, sync::sync_close, sync::sync_forget
        ]);
    builder
        .run(tauri::generate_context!())
        .expect("could not launch Grimoire");
}
