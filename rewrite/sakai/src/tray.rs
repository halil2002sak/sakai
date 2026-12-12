// tray.rs - Windows tepsi ikonu (Shell_NotifyIcon, harici paket yok)
#![cfg(windows)]

use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, Ordering};
use winapi::shared::minwindef::{LPARAM, LRESULT, UINT, WPARAM};
use winapi::shared::windef::{HMENU, HWND, POINT};
use winapi::um::libloaderapi::GetModuleHandleW;
use winapi::um::errhandlingapi::GetLastError;
use winapi::um::shellapi::{
    Shell_NotifyIconW, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE, NIM_MODIFY, NIM_SETVERSION,
    NOTIFYICON_VERSION_4, NOTIFYICONDATAW,
};
use winapi::um::winuser::*;

fn izle(satir: &str) {
    use std::io::Write;
    let yol = std::env::current_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join("data")
        .join("tray.log");
    if let Some(ust) = yol.parent() {
        let _ = std::fs::create_dir_all(ust);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&yol) {
        let _ = writeln!(f, "{satir}");
    }
}

static ANA: AtomicIsize = AtomicIsize::new(0);
static TRAY_PENCERE: AtomicIsize = AtomicIsize::new(0);
static HAZIR: AtomicBool = AtomicBool::new(false);
static DURUM: AtomicI32 = AtomicI32::new(0);

pub fn durum_koy(d: i32) {
    DURUM.store(d, Ordering::Relaxed);
    let pencere = TRAY_PENCERE.load(Ordering::Relaxed) as HWND;
    if !pencere.is_null() && HAZIR.load(Ordering::Relaxed) {
        unsafe {
            PostMessageW(pencere, WM_APP + 2, 0, 0);
        }
    }
}

pub fn hazir() -> bool {
    HAZIR.load(Ordering::Relaxed)
}

pub fn temizle() {
    let pencere = TRAY_PENCERE.load(Ordering::Relaxed) as HWND;
    if pencere.is_null() || !HAZIR.load(Ordering::Relaxed) {
        return;
    }
    unsafe {
        let mut veri: NOTIFYICONDATAW = std::mem::zeroed();
        veri.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
        veri.hWnd = pencere;
        veri.uID = TRAY_ID;
        Shell_NotifyIconW(NIM_DELETE, &mut veri);
    }
    HAZIR.store(false, Ordering::Relaxed);
}

const TRAY_ID: UINT = 1;
const WM_TRAY: UINT = WM_APP + 1;

fn genis(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

unsafe extern "system" fn pencere_proc(
    hwnd: HWND,
    mesaj: UINT,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if mesaj == WM_APP + 2 {
        let d = DURUM.load(Ordering::Relaxed);
        let mut veri: NOTIFYICONDATAW = std::mem::zeroed();
        veri.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
        veri.hWnd = hwnd;
        veri.uID = TRAY_ID;
        veri.uFlags = NIF_ICON;
        veri.hIcon = ikon_yukle(d);
        Shell_NotifyIconW(NIM_MODIFY, &mut veri);
        return 0;
    }
    if mesaj == WM_TRAY {
        let olay = (lparam & 0xFFFF) as UINT;
        let ana = ANA.load(Ordering::Relaxed) as HWND;
        if ana.is_null() {
            return 0;
        }
        match olay {
            WM_LBUTTONUP => {
                if IsWindowVisible(ana) != 0 {
                    ShowWindow(ana, SW_HIDE);
                } else {
                    ShowWindow(ana, SW_SHOW);
                    SetForegroundWindow(ana);
                }
            }
            WM_RBUTTONUP => {
                let menu: HMENU = CreatePopupMenu();
                AppendMenuW(menu, MF_STRING, 1, genis("Show / Hide").as_ptr());
                AppendMenuW(menu, MF_SEPARATOR, 0, std::ptr::null());
                AppendMenuW(menu, MF_STRING, 2, genis("Quit").as_ptr());
                let mut nokta = POINT { x: 0, y: 0 };
                GetCursorPos(&mut nokta);
                SetForegroundWindow(hwnd);
                let secim = TrackPopupMenu(
                    menu,
                    TPM_RIGHTBUTTON | TPM_RETURNCMD | TPM_NONOTIFY,
                    nokta.x,
                    nokta.y,
                    0,
                    hwnd,
                    std::ptr::null(),
                );
                DestroyMenu(menu);
                if secim == 1 {
                    if IsWindowVisible(ana) != 0 {
                        ShowWindow(ana, SW_HIDE);
                    } else {
                        ShowWindow(ana, SW_SHOW);
                        SetForegroundWindow(ana);
                    }
                } else if secim == 2 {
                    let mut veri: NOTIFYICONDATAW = std::mem::zeroed();
                    veri.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
                    veri.hWnd = hwnd;
                    veri.uID = TRAY_ID;
                    Shell_NotifyIconW(NIM_DELETE, &mut veri);
                    std::process::exit(0);
                }
            }
            _ => {}
        }
        return 0;
    }
    DefWindowProcW(hwnd, mesaj, wparam, lparam)
}

fn ikon_yukle(durum: i32) -> winapi::shared::windef::HICON {
    // ikon exe icine gomulu; gecici dosyaya yazip LoadImageW ile yukle
    // durum: 0 bos (gri), 1 mesgul (amber), 2 hata (kirmizi)
    static ICO: &[u8] = include_bytes!("../build/icon.ico");
    static ICO_BUSY: &[u8] = include_bytes!("../build/icon-busy.ico");
    static ICO_ERR: &[u8] = include_bytes!("../build/icon-error.ico");
    let (baytlar, ad) = match durum {
        1 => (ICO_BUSY, "sakai-tray-busy.ico"),
        2 => (ICO_ERR, "sakai-tray-error.ico"),
        _ => (ICO, "sakai-tray.ico"),
    };
    let yol = std::env::temp_dir().join(ad);
    if std::fs::write(&yol, baytlar).is_ok() {
        let ad = genis(&yol.to_string_lossy());
        let ikon = unsafe {
            LoadImageW(
                std::ptr::null_mut(),
                ad.as_ptr(),
                IMAGE_ICON,
                16,
                16,
                LR_LOADFROMFILE,
            )
        };
        izle(&format!("loadimage={:?} err={}", ikon, unsafe { GetLastError() }));
        if !ikon.is_null() {
            return ikon as winapi::shared::windef::HICON;
        }
    }
    let ikon = unsafe { LoadIconW(std::ptr::null_mut(), IDI_APPLICATION) };
    izle(&format!("loadicon={:?}", ikon));
    ikon
}

pub fn baslat(ana: isize) {
    ANA.store(ana, Ordering::Relaxed);
    std::thread::spawn(move || unsafe {
        let sinif_adi = genis("sakai_tray");
        let modul = GetModuleHandleW(std::ptr::null());
        let mut sinif: WNDCLASSW = std::mem::zeroed();
        sinif.lpfnWndProc = Some(pencere_proc);
        sinif.hInstance = modul;
        sinif.lpszClassName = sinif_adi.as_ptr();
        RegisterClassW(&sinif);

        let pencere = CreateWindowExW(
            0,
            sinif_adi.as_ptr(),
            genis("sakai-tray").as_ptr(),
            0,
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            std::ptr::null_mut(),
            modul,
            std::ptr::null_mut(),
        );
        izle(&format!("pencere={:?}", pencere));
        if pencere.is_null() {
            return;
        }
        TRAY_PENCERE.store(pencere as isize, Ordering::Relaxed);

        let mut veri: NOTIFYICONDATAW = std::mem::zeroed();
        veri.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
        veri.hWnd = pencere;
        veri.uID = TRAY_ID;
        veri.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        veri.uCallbackMessage = WM_TRAY;
        veri.hIcon = ikon_yukle(0);
        let ipucu = genis("sakai");
        for (i, c) in ipucu.iter().take(127).enumerate() {
            veri.szTip[i] = *c;
        }
        izle(&format!("hIcon={:?} cb={}", veri.hIcon, veri.cbSize));
        let mut ok = Shell_NotifyIconW(NIM_ADD, &mut veri);
        izle(&format!("add={ok} err={} cb={}", GetLastError(), veri.cbSize));
        if ok == 0 {
            // V2 boyutu ile tekrar dene (guidItem oncesi)
            veri.cbSize = (&veri.guidItem as *const _ as usize
                - &veri as *const _ as usize) as u32;
            ok = Shell_NotifyIconW(NIM_ADD, &mut veri);
            izle(&format!("add_v2={ok} err={} cb={}", GetLastError(), veri.cbSize));
        }
        if ok != 0 {
            HAZIR.store(true, Ordering::Relaxed);
            veri.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
            unsafe { *veri.u.uVersion_mut() = NOTIFYICON_VERSION_4; }
            let ok2 = Shell_NotifyIconW(NIM_SETVERSION, &mut veri);
            izle(&format!("ver={ok2} err={}", GetLastError()));
        }

        let mut mesaj: MSG = std::mem::zeroed();
        while GetMessageW(&mut mesaj, 0 as _, 0, 0) > 0 {
            TranslateMessage(&mesaj);
            DispatchMessageW(&mesaj);
        }
    });
}
