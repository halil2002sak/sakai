// brand.ts - marka tek kaynak: brand.json. Isim degisirse SADECE brand.json degisir.
import b from "./brand.json";

export const APP_NAME = b.name;
export const APP_SLUG = b.slug;
export const APP_ID = b.appId;
export const APP_TITLE = APP_NAME;
export const APP_DESCRIPTION = `${APP_NAME} - local model gateway`;
export const APP_DATA_FILE = b.dbFile;
// localStorage anahtarlari (teknik; kullanici degisince gerekirse tasinir)
export const LS_PREFIX = "sakai_";
export const brand = (s: string) => s.replaceAll("sakai", APP_NAME).replaceAll("Sakai", APP_NAME);

