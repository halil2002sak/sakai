// sakai kurulum: tek dosya, Rust ile yazilmis kurulum ve kaldirma.
// Kullanim:
//   sakai-setup.exe            -> kur ve baslat
//   sakai-setup.exe --uninstall -> kaldir
//
// Dosyalar %LOCALAPPDATA%\Programs\sakai altina cikar.
// Kisayollar: masaustu + baslat menusu.

use include_dir::{include_dir, Dir};
use std::path::{Path, PathBuf};

static PAYLOAD: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/payload");

const UYGULAMA: &str = "sakai";
const SURUM: &str = "1.0.0";

fn local_appdata() -> PathBuf {
    std::env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn appdata() -> PathBuf {
    std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn hedef_klasor() -> PathBuf {
    std::env::var("SAKAI_SETUP_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| local_appdata().join("Programs").join(UYGULAMA))
}

fn main() {
    let kaldir = std::env::args().any(|a| a == "--uninstall");
    if kaldir {
        if let Err(e) = kaldir_uygula() {
            eprintln!("kaldirma hatasi: {e}");
            std::process::exit(1);
        }
        return;
    }
    match kur() {
        Ok(exe) => {
            let _ = std::process::Command::new(exe).spawn();
        }
        Err(e) => {
            eprintln!("kurulum hatasi: {e}");
            std::process::exit(1);
        }
    }
}

fn kur() -> Result<PathBuf, String> {
    let hedef = hedef_klasor();
    std::fs::create_dir_all(&hedef).map_err(|e| format!("{}: {e}", hedef.display()))?;
    std::fs::create_dir_all(hedef.join("pools")).map_err(|e| format!("pools ({}): {e}", hedef.display()))?;
    std::fs::create_dir_all(hedef.join("data")).map_err(|e| format!("data ({}): {e}", hedef.display()))?;

    dosyalari_cikar(&PAYLOAD, &hedef)?;

    let exe = hedef.join("sakai-app.exe");
    if !exe.exists() {
        return Err("sakai-app.exe pakette yok".into());
    }

    kisayol_olustur(&exe, &hedef);
    kayit_ekle(&hedef, &exe);

    Ok(exe)
}

fn dosyalari_cikar(dir: &Dir<'_>, hedef: &Path) -> Result<(), String> {
    for dosya in dir.files() {
        let ad = dosya.path().file_name().unwrap_or_default();
        let yol = hedef.join(ad);
        std::fs::write(&yol, dosya.contents())
            .map_err(|e| format!("{}: {e}", yol.display()))?;
    }
    for alt in dir.dirs() {
        let ad = alt.path().file_name().unwrap_or_default();
        let alt_hedef = hedef.join(ad);
        std::fs::create_dir_all(&alt_hedef)
            .map_err(|e| format!("{}: {e}", alt_hedef.display()))?;
        dosyalari_cikar(alt, &alt_hedef)?;
    }
    Ok(())
}

fn kisayol_olustur(exe: &Path, klasor: &Path) {
    let mut yollar: Vec<PathBuf> = Vec::new();
    if let Ok(masaustu) = std::env::var("USERPROFILE") {
        yollar.push(PathBuf::from(masaustu).join("Desktop").join("sakai.lnk"));
    }
    yollar.push(
        appdata()
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("sakai.lnk"),
    );
    for yol in yollar {
        if let Some(ust) = yol.parent() {
            let _ = std::fs::create_dir_all(ust);
        }
        if let Ok(mut s) = mslnk::ShellLink::new(exe) {
            s.set_name(Some(UYGULAMA.to_string()));
            s.set_working_dir(Some(klasor.to_string_lossy().to_string()));
            s.set_icon_location(Some(exe.to_string_lossy().to_string()));
            let _ = s.create_lnk(&yol);
        }
    }
}

fn kayit_ekle(klasor: &Path, exe: &Path) {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let yol = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\sakai";
    if let Ok((anahtar, _)) = hkcu.create_subkey(yol) {
        let _ = anahtar.set_value("DisplayName", &"sakai");
        let _ = anahtar.set_value("DisplayVersion", &SURUM);
        let _ = anahtar.set_value("Publisher", &"Halil Sak");
        let _ = anahtar.set_value("InstallLocation", &klasor.to_string_lossy().to_string());
        let _ = anahtar.set_value("DisplayIcon", &exe.to_string_lossy().to_string());
        let kaldirici = format!("\"{}\" --uninstall", exe.to_string_lossy());
        let _ = anahtar.set_value("UninstallString", &kaldirici);
        let _ = anahtar.set_value("QuietUninstallString", &kaldirici);
        let _ = anahtar.set_value("NoModify", &1u32);
        let _ = anahtar.set_value("NoRepair", &1u32);
    }
}

fn kaldir_uygula() -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    // once uygulamayi kapat
    let _ = std::process::Command::new("taskkill")
        .args(["/IM", "sakai-app.exe", "/F"])
        .output();
    let _ = std::process::Command::new("taskkill")
        .args(["/IM", "sakai-gateway.exe", "/F"])
        .output();

    // kisayollar
    if let Ok(profil) = std::env::var("USERPROFILE") {
        let _ = std::fs::remove_file(PathBuf::from(profil).join("Desktop").join("sakai.lnk"));
    }
    let _ = std::fs::remove_file(
        appdata()
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("sakai.lnk"),
    );

    // kayit
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let _ = hkcu.delete_subkey_all(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\sakai");

    // dosyalar (data klasorune dokunmuyoruz: sohbetler kalsin)
    let hedef = hedef_klasor();
    if hedef.exists() {
        for giris in std::fs::read_dir(&hedef).map_err(|e| e.to_string())? {
            let giris = giris.map_err(|e| e.to_string())?;
            let ad = giris.file_name().to_string_lossy().to_string();
            if ad == "data" {
                continue;
            }
            let yol = giris.path();
            if yol.is_dir() {
                let _ = std::fs::remove_dir_all(&yol);
            } else {
                let _ = std::fs::remove_file(&yol);
            }
        }
        let _ = std::fs::remove_dir(&hedef);
    }
    Ok(())
}
