// info.tsx - hakkinda penceresi ve uygulama ici onay diyalogu.
import { useEffect } from "react";

import { Btn } from "./ui";
import { APP_DATA_FILE } from "./brand";
import { Close, Wordmark } from "./icons";

export type Onay = {
  baslik: string;
  metin?: string;
  onay?: string;
  tehlike?: boolean;
  onYes: () => void;
};

function Kapat({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="diyalog-kapat" onClick={onClose} aria-label="close">
      <Close size={13} />
    </button>
  );
}

export function InfoDialog(props: {
  open: boolean;
  onClose: () => void;
  gateway: string;
  version: string;
  t: (k: string) => string;
}) {
  const { t, open } = props;

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, props]);

  if (!open) return null;

  const satirlar: [string, string][] = [
    [t("info.version"), props.version],
    [t("info.gateway"), props.gateway.replace(/^https?:\/\//, "")],
    [t("info.database"), "~/.sakai/data/" + APP_DATA_FILE],
    [t("info.data"), "~/.sakai/data/"],
  ];

  return (
    <div className="perde" onClick={props.onClose}>
      <div className="diyalog hakkinda" onClick={(e) => e.stopPropagation()} role="dialog">
        <Kapat onClose={props.onClose} />
        <Wordmark width={152} className="hakkinda-logo" />
        <p className="hakkinda-not">{t("info.note")}</p>

        <div className="hakkinda-tablo">
          {satirlar.map(([ad, deger]) => (
            <div key={ad}>
              <span>{ad}</span>
              <span className="mono">{deger}</span>
            </div>
          ))}
        </div>

        <div className="hakkinda-kisa">
          <span className="hakkinda-bas">{t("info.shortcuts")}</span>
          <div className="kisa-izgara">
            <span>
              <kbd>Ctrl</kbd> <kbd>K</kbd> {t("info.command")}
            </span>
            <span>
              <kbd>Ctrl</kbd> <kbd>T</kbd> {t("tab.newChat")}
            </span>
            <span>
              <kbd>Ctrl</kbd> <kbd>W</kbd> {t("info.closeTab")}
            </span>
            <span>
              <kbd>Ctrl</kbd> <kbd>,</kbd> {t("tab.settings")}
            </span>
            <span>
              <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>S</kbd> {t("tab.sessions")}
            </span>
            <span>
              <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>E</kbd> {t("tab.logs")}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConfirmDialog(props: {
  onay: Onay | null;
  onClose: () => void;
  t: (k: string) => string;
}) {
  const { onay, t } = props;

  useEffect(() => {
    if (!onay) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onay, props]);

  if (!onay) return null;

  return (
    <div className="perde" onClick={props.onClose}>
      <div className="diyalog kucuk" onClick={(e) => e.stopPropagation()} role="dialog">
        <h3>{onay.baslik}</h3>
        {onay.metin && <p>{onay.metin}</p>}
        <div className="diyalog-eylem">
          <Btn onClick={props.onClose}>
            {t("dialog.cancel")}
          </Btn>
          <button
            type="button"
            className={`sayfa-btn ${onay.tehlike === false ? "dolu" : "tehlike"}`}
            onClick={() => {
              onay.onYes();
              props.onClose();
            }}
          >
            {onay.onay ?? t("dialog.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
