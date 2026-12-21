// ui-ayar.ts - arayuzde gorunecek ogeler (kullanici secer, localStorage'da saklanir).

export type HomeWidgets = {
  greeting: boolean;
  prompt: boolean;
  suggestions: boolean;
  recent: boolean;
  apps: boolean;
  status: boolean;
  workspace: boolean;
};

export type UiAyar = {
  tabs: boolean;
  home: HomeWidgets;
};

export const VARSAYILAN_UI: UiAyar = {
  tabs: true,
  home: {
    greeting: true,
    prompt: true,
    suggestions: false,
    recent: true,
    apps: false,
    status: false,
    workspace: false,
  },
};

const ANAHTAR = "sakai_ui";

export function okuUi(): UiAyar {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (!ham) return VARSAYILAN_UI;
    const v = JSON.parse(ham) as Partial<UiAyar>;
    return {
      tabs: typeof v.tabs === "boolean" ? v.tabs : VARSAYILAN_UI.tabs,
      home: { ...VARSAYILAN_UI.home, ...(v.home && typeof v.home === "object" ? v.home : {}) },
    };
  } catch {
    return VARSAYILAN_UI;
  }
}

export function yazUi(ui: UiAyar): void {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(ui));
  } catch {
    /* kota */
  }
}
