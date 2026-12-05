use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrayState {
    last_slot: Option<String>,
    active_wallpaper: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopInfo {
    pub data_dir: String,
    pub active_wallpaper: Option<String>,
    pub autostart: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub scale_factor: f64,
    pub is_primary: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MultiMonitorLayout {
    pub monitors: Vec<MonitorInfo>,
    pub total_width: u32,
    pub total_height: u32,
    pub primary_width: u32,
    pub primary_height: u32,
}

fn atmos_data_dir() -> Result<PathBuf, String> {
    let base = dirs::data_local_dir()
        .ok_or_else(|| "Unable to resolve local application data directory".to_string())?;
    let dir = base.join("AtmosWallpaper");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create Atmos Wallpaper data directory: {e}"))?;
    Ok(dir)
}

fn state_file_path(data_dir: &PathBuf) -> PathBuf {
    data_dir.join("tray-state.json")
}

fn load_tray_state(data_dir: &PathBuf) -> TrayState {
    let path = state_file_path(data_dir);
    fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<TrayState>(&raw).ok())
        .unwrap_or_default()
}

fn save_tray_state(data_dir: &PathBuf, state: &TrayState) -> Result<(), String> {
    let path = state_file_path(data_dir);
    let json = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Failed to serialize tray state: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write tray state: {e}"))
}

fn system_font_db() -> Arc<resvg::usvg::fontdb::Database> {
    static FONT_DB: OnceLock<Arc<resvg::usvg::fontdb::Database>> = OnceLock::new();
    FONT_DB
        .get_or_init(|| {
            let mut db = resvg::usvg::fontdb::Database::new();
            db.load_system_fonts();
            Arc::new(db)
        })
        .clone()
}

fn render_svg_to_png(svg: &str, width: u32, height: u32) -> Result<Vec<u8>, String> {
    if width == 0 || height == 0 {
        return Err("Wallpaper width and height must be greater than zero".to_string());
    }

    let options = resvg::usvg::Options {
        fontdb: system_font_db(),
        ..resvg::usvg::Options::default()
    };
    let tree = resvg::usvg::Tree::from_str(svg, &options)
        .map_err(|e| format!("Failed to parse SVG: {e}"))?;

    let mut pixmap = tiny_skia::Pixmap::new(width, height)
        .ok_or_else(|| format!("Failed to allocate {width}x{height} pixel buffer"))?;

    let svg_size = tree.size();
    let sx = width as f32 / svg_size.width().max(1.0);
    let sy = height as f32 / svg_size.height().max(1.0);
    let transform = tiny_skia::Transform::from_scale(sx, sy);

    resvg::render(&tree, transform, &mut pixmap.as_mut());

    pixmap
        .encode_png()
        .map_err(|e| format!("Failed to encode wallpaper PNG: {e}"))
}

#[cfg(windows)]
fn encode_wide_null(s: &str) -> Vec<u16> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn set_windows_wallpaper(path: &PathBuf) -> Result<(), String> {
    use std::ffi::c_void;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        SystemParametersInfoW, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE, SPI_SETDESKWALLPAPER,
    };

    let path_str = path.to_string_lossy();
    let wide_path = encode_wide_null(&path_str);

    let ok = unsafe {
        SystemParametersInfoW(
            SPI_SETDESKWALLPAPER,
            0,
            wide_path.as_ptr() as *mut c_void,
            SPIF_UPDATEINIFILE | SPIF_SENDCHANGE,
        )
    };

    if ok == 0 {
        return Err("Windows SystemParametersInfoW failed to apply desktop wallpaper".to_string());
    }
    Ok(())
}

#[cfg(not(windows))]
fn set_windows_wallpaper(_path: &PathBuf) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
fn set_windows_wallpaper_style(fit_mode: &str) -> Result<(), String> {
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ,
    };

    let subkey = encode_wide_null("Control Panel\\Desktop");
    let mut hkey: HKEY = std::ptr::null_mut();

    let open_status = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        )
    };

    if open_status != ERROR_SUCCESS {
        return Err(format!(
            "Failed to open Windows Desktop registry key for writing (code {open_status})"
        ));
    }

    let style_value = if fit_mode == "span" { "22" } else { "10" };
    let write_reg_sz = |name: &str, value: &str| -> Result<(), String> {
        let wide_name = encode_wide_null(name);
        let wide_val = encode_wide_null(value);
        let byte_len = (wide_val.len() * std::mem::size_of::<u16>()) as u32;
        let status = unsafe {
            RegSetValueExW(
                hkey,
                wide_name.as_ptr(),
                0,
                REG_SZ,
                wide_val.as_ptr() as *const u8,
                byte_len,
            )
        };
        if status == ERROR_SUCCESS {
            Ok(())
        } else {
            Err(format!(
                "Failed to set Windows Desktop registry value {name} (code {status})"
            ))
        }
    };

    let result = write_reg_sz("WallpaperStyle", style_value)
        .and_then(|_| write_reg_sz("TileWallpaper", "0"));

    unsafe {
        RegCloseKey(hkey);
    }

    result
}

#[cfg(not(windows))]
fn set_windows_wallpaper_style(_fit_mode: &str) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
async fn apply_wallpaper_svg(
    svg: String,
    width: u32,
    height: u32,
    fit_mode: Option<String>,
) -> Result<String, String> {
    let mode = fit_mode.unwrap_or_else(|| "fill".to_string());
    tauri::async_runtime::spawn_blocking(move || {
        let png_bytes = render_svg_to_png(&svg, width, height)?;
        let data_dir = atmos_data_dir()?;
        let mut state = load_tray_state(&data_dir);

        let (next_slot, next_file, prev_file) = match state.last_slot.as_deref() {
            Some("a") => ("b", "wallpaper-b.png", "wallpaper-a.png"),
            _ => ("a", "wallpaper-a.png", "wallpaper-b.png"),
        };

        let next_path = data_dir.join(next_file);
        let prev_path = data_dir.join(prev_file);

        fs::write(&next_path, &png_bytes)
            .map_err(|e| format!("Failed to save wallpaper PNG: {e}"))?;

        set_windows_wallpaper_style(&mode)?;
        set_windows_wallpaper(&next_path)?;

        let _ = fs::remove_file(&prev_path);

        let next_path_str = next_path.to_string_lossy().into_owned();
        state.last_slot = Some(next_slot.to_string());
        state.active_wallpaper = Some(next_path_str.clone());
        save_tray_state(&data_dir, &state)?;

        Ok(next_path_str)
    })
    .await
    .map_err(|e| format!("Wallpaper task failed: {e}"))?
}

#[cfg(windows)]
const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
#[cfg(windows)]
const RUN_VALUE_NAME: &str = "AtmosWallpaper";

#[cfg(windows)]
fn get_autostart_impl() -> Result<bool, String> {
    use windows_sys::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    };

    let subkey = encode_wide_null(RUN_SUBKEY);
    let value_name = encode_wide_null(RUN_VALUE_NAME);
    let mut hkey: HKEY = std::ptr::null_mut();

    let open_status = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_READ,
            &mut hkey,
        )
    };

    if open_status != ERROR_SUCCESS {
        if open_status == ERROR_FILE_NOT_FOUND {
            return Ok(false);
        }
        return Err(format!("Failed to open Windows Run registry key (code {open_status})"));
    }

    let query_status = unsafe {
        RegQueryValueExW(
            hkey,
            value_name.as_ptr(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };

    unsafe {
        RegCloseKey(hkey);
    }

    match query_status {
        ERROR_SUCCESS => Ok(true),
        ERROR_FILE_NOT_FOUND => Ok(false),
        code => Err(format!("Failed to query Atmos Wallpaper autostart value (code {code})")),
    }
}

#[cfg(not(windows))]
fn get_autostart_impl() -> Result<bool, String> {
    Ok(false)
}

#[cfg(windows)]
fn set_autostart_impl(enabled: bool) -> Result<bool, String> {
    use windows_sys::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    let subkey = encode_wide_null(RUN_SUBKEY);
    let value_name = encode_wide_null(RUN_VALUE_NAME);
    let mut hkey: HKEY = std::ptr::null_mut();

    let open_status = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        )
    };

    if open_status != ERROR_SUCCESS {
        return Err(format!(
            "Failed to open Windows Run registry key for writing (code {open_status})"
        ));
    }

    let result = if enabled {
        let exe_path = std::env::current_exe()
            .map_err(|e| format!("Failed to resolve Atmos Wallpaper executable path: {e}"))?;
        let quoted_cmd = format!("\"{}\" --minimized", exe_path.display());
        let wide_cmd = encode_wide_null(&quoted_cmd);
        let byte_len = (wide_cmd.len() * std::mem::size_of::<u16>()) as u32;

        let status = unsafe {
            RegSetValueExW(
                hkey,
                value_name.as_ptr(),
                0,
                REG_SZ,
                wide_cmd.as_ptr() as *const u8,
                byte_len,
            )
        };
        if status == ERROR_SUCCESS {
            Ok(true)
        } else {
            Err(format!("Failed to enable autostart in Windows Registry (code {status})"))
        }
    } else {
        let status = unsafe { RegDeleteValueW(hkey, value_name.as_ptr()) };
        if status == ERROR_SUCCESS || status == ERROR_FILE_NOT_FOUND {
            Ok(false)
        } else {
            Err(format!("Failed to disable autostart in Windows Registry (code {status})"))
        }
    };

    unsafe {
        RegCloseKey(hkey);
    }

    result
}

#[cfg(not(windows))]
fn set_autostart_impl(_enabled: bool) -> Result<bool, String> {
    Ok(false)
}

#[tauri::command]
fn get_autostart() -> Result<bool, String> {
    get_autostart_impl()
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    set_autostart_impl(enabled)
}

#[tauri::command]
fn get_desktop_info() -> Result<DesktopInfo, String> {
    let data_dir = atmos_data_dir()?;
    let state = load_tray_state(&data_dir);
    let active_wallpaper = state
        .active_wallpaper
        .filter(|p| PathBuf::from(p).exists())
        .or_else(|| {
            ["wallpaper-a.png", "wallpaper-b.png"]
                .iter()
                .map(|name| data_dir.join(name))
                .find(|p| p.exists())
                .map(|p| p.to_string_lossy().into_owned())
        });
    let autostart = get_autostart_impl()?;

    Ok(DesktopInfo {
        data_dir: data_dir.to_string_lossy().into_owned(),
        active_wallpaper,
        autostart,
    })
}

#[tauri::command]
fn get_monitors(app: AppHandle) -> Result<MultiMonitorLayout, String> {
    let available = app
        .available_monitors()
        .map_err(|e| format!("Failed to enumerate monitors: {e}"))?;
    let primary = app
        .primary_monitor()
        .map_err(|e| format!("Failed to detect primary monitor: {e}"))?;

    let primary_key = primary.as_ref().map(|m| {
        let pos = m.position();
        let size = m.size();
        (pos.x, pos.y, size.width, size.height)
    });

    if available.is_empty() {
        return Ok(MultiMonitorLayout {
            monitors: Vec::new(),
            total_width: 0,
            total_height: 0,
            primary_width: 0,
            primary_height: 0,
        });
    }

    let mut monitors = Vec::with_capacity(available.len());
    let mut min_x = i64::MAX;
    let mut min_y = i64::MAX;
    let mut max_x = i64::MIN;
    let mut max_y = i64::MIN;
    let mut matched_primary = false;

    for (idx, m) in available.iter().enumerate() {
        let pos = m.position();
        let size = m.size();
        let name = m
            .name()
            .cloned()
            .unwrap_or_else(|| format!("Display {}", idx + 1));
        let is_primary = primary_key == Some((pos.x, pos.y, size.width, size.height));
        if is_primary {
            matched_primary = true;
        }

        let x0 = pos.x as i64;
        let y0 = pos.y as i64;
        let x1 = x0 + size.width as i64;
        let y1 = y0 + size.height as i64;
        min_x = min_x.min(x0);
        min_y = min_y.min(y0);
        max_x = max_x.max(x1);
        max_y = max_y.max(y1);

        monitors.push(MonitorInfo {
            name,
            width: size.width,
            height: size.height,
            x: pos.x,
            y: pos.y,
            scale_factor: m.scale_factor(),
            is_primary,
        });
    }

    if !matched_primary {
        if let Some(first) = monitors.first_mut() {
            first.is_primary = true;
        }
    }

    let (primary_width, primary_height) = monitors
        .iter()
        .find(|m| m.is_primary)
        .map(|m| (m.width, m.height))
        .unwrap_or((0, 0));

    let total_width = (max_x - min_x).max(1) as u32;
    let total_height = (max_y - min_y).max(1) as u32;

    Ok(MultiMonitorLayout {
        monitors,
        total_width,
        total_height,
        primary_width,
        primary_height,
    })
}

const ALLOWED_UPDATE_PREFIX: &str =
    "https://github.com/neunreg/Atmos.Wallpaper/releases/download/";

fn validate_update_url(url: &str) -> Result<(), String> {
    if !url.starts_with(ALLOWED_UPDATE_PREFIX) {
        return Err("Update download URL is not from the official Atmos Wallpaper releases.".to_string());
    }
    let lower = url.to_ascii_lowercase();
    if !lower.ends_with(".exe") && !lower.ends_with(".msi") {
        return Err("Update asset must be a Windows .exe or .msi installer.".to_string());
    }
    Ok(())
}

#[tauri::command]
fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
async fn install_app_update(
    app: AppHandle,
    download_url: String,
    file_name: String,
) -> Result<(), String> {
    validate_update_url(&download_url)?;

    let safe_name: String = file_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    let final_name = if safe_name.is_empty() {
        "Atmos.Wallpaper-update-setup.exe".to_string()
    } else {
        safe_name
    };

    let installer_path = tauri::async_runtime::spawn_blocking(move || -> Result<PathBuf, String> {
        let dest = std::env::temp_dir().join(final_name);
        let dest_str = dest.to_string_lossy().into_owned();

        let status = std::process::Command::new("curl.exe")
            .args(["-fsSL", "-o", &dest_str, &download_url])
            .status()
            .map_err(|e| format!("Failed to launch curl.exe for update download: {e}"))?;

        if !status.success() {
            return Err(format!("Failed to download update installer (exit code {:?})", status.code()));
        }

        if !dest.exists() {
            return Err("Downloaded update installer file was not found.".to_string());
        }

        std::process::Command::new(&dest)
            .spawn()
            .map_err(|e| format!("Failed to launch update installer: {e}"))?;

        Ok(dest)
    })
    .await
    .map_err(|e| format!("Update task failed: {e}"))??;

    let _ = installer_path;
    // Exit running app cleanly so the NSIS installer can replace the executable without file locks
    app.exit(0);
    Ok(())
}

fn show_and_focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let open_item = MenuItemBuilder::with_id("open", "Open Atmos Wallpaper").build(app)?;
            let apply_item = MenuItemBuilder::with_id("apply", "Apply Wallpaper Now").build(app)?;
            let separator = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Atmos Wallpaper").build(app)?;

            let menu = MenuBuilder::new(app)
                .items(&[&open_item, &apply_item, &separator, &quit_item])
                .build()?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Atmos Wallpaper — Live Wallpaper Studio")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_and_focus_main(app),
                    "apply" => {
                        let _ = app.emit("tray-apply-now", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_and_focus_main(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }

            tray_builder.build(app)?;

            let start_minimized = std::env::args().any(|a| a == "--minimized" || a == "--tray");
            if !start_minimized {
                show_and_focus_main(app.handle());
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            apply_wallpaper_svg,
            get_autostart,
            set_autostart,
            get_desktop_info,
            get_monitors,
            get_app_version,
            install_app_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Atmos Wallpaper");
}

#[cfg(test)]
mod tests {
    use super::{render_svg_to_png, validate_update_url};

    #[test]
    fn validate_update_url_enforces_official_release_prefix_and_extension() {
        assert!(validate_update_url(
            "https://github.com/neunreg/Atmos.Wallpaper/releases/download/v0.7.0/Atmos.Wallpaper_0.7.0_x64-setup.exe"
        )
        .is_ok());
        assert!(validate_update_url("https://evil.example.com/setup.exe").is_err());
        assert!(validate_update_url(
            "https://github.com/neunreg/Atmos.Wallpaper/releases/download/v0.7.0/readme.txt"
        )
        .is_err());
    }

    #[test]
    fn render_svg_to_png_rejects_zero_dimensions() {
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"></svg>"#;
        assert!(render_svg_to_png(svg, 0, 16).is_err());
        assert!(render_svg_to_png(svg, 16, 0).is_err());
        assert!(render_svg_to_png(svg, 0, 0).is_err());
    }

    #[test]
    fn render_svg_to_png_produces_valid_png_header() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#112233"/></svg>"##;
        let bytes = render_svg_to_png(svg, 16, 16).expect("valid SVG should render to PNG");
        assert!(bytes.len() > 4);
        assert_eq!(&bytes[..4], &[0x89, b'P', b'N', b'G']);
    }

    #[test]
    fn render_svg_to_png_renders_monospace_text_with_system_fonts() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="160" height="48"><rect width="160" height="48" fill="#05090e"/><text x="12" y="34" font-family="monospace" font-size="24" fill="#7affc1">ATMOS</text></svg>"##;
        let bytes = render_svg_to_png(svg, 160, 48)
            .expect("SVG with monospace text should render to PNG");
        assert!(bytes.len() > 8);
        assert_eq!(&bytes[..4], &[0x89, b'P', b'N', b'G']);
    }
}
