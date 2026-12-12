use std::path::PathBuf;
fn dene(etiket: &str, yol: PathBuf) {
    match std::fs::create_dir_all(&yol) {
        Ok(_) => println!("{etiket} OK {}", yol.display()),
        Err(e) => println!("{etiket} HATA {} -> {e}", yol.display()),
    }
}
fn main() {
    println!("cwd={:?}", std::env::current_dir());
    println!("user={:?}", std::env::var("USERNAME"));
    println!("localappdata={:?}", std::env::var("LOCALAPPDATA"));
    dene("proje", PathBuf::from("tmp-build/yaz-test"));
    dene("local", PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_default()).join("sakai-yaz"));
    dene("home", PathBuf::from(std::env::var("USERPROFILE").unwrap_or_default()).join("sakai-yaz"));
}
