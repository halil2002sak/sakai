// brand.ts - uygulama adi tek yerde. Isim degisirse SADECE burasi degisir.
export const APP_NAME = "sakai"; // <- isim degisirse burayi degistir (Electron: apps/desktop/electron/main.cjs BRAND)
export const APP_ID = "com.halilsak.sakai";
export const APP_TITLE = APP_NAME;
export const APP_DESCRIPTION = `${APP_NAME} - local model gateway`;
export const APP_DATA_FILE = "sakai.db";
// localStorage anahtarlari (teknik; kullanici degisince gerekirse tasinir)
export const LS_PREFIX = "sakai_";
export const brand = (s: string) => s.replaceAll("sakai", APP_NAME).replaceAll("Sakai", APP_NAME);
