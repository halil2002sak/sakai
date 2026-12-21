// shell/PencereKontrol.tsx - pencere denetimleri (her zaman gorunur, VS Code gibi sag ust)
import { useEffect, useState } from "react";
import { IconButton, MinusIcon, SquareIcon, XIcon } from "monocolor/react";
import { winApi } from "../win";

export function PencereKontrol({ t }: { t: (k: string) => string }) {
  const api = winApi();
  const [max, setMax] = useState(false);

  useEffect(() => {
    if (!api) return;
    api.isMax().then(setMax).catch(() => {});
    return api.onState(setMax);
  }, [api]);

  if (!api) return null;

  return (
    <div className="flex items-center gap-0.5 [-webkit-app-region:no-drag]">
      <IconButton
        label={t("window.minimize")}
        size="sm"
        variant="ghost"
        className="size-7 rounded-md"
        onClick={() => api.minimize()}
      >
        <MinusIcon size="sm" />
      </IconButton>
      <IconButton
        label={max ? t("window.restore") : t("window.maximize")}
        size="sm"
        variant="ghost"
        className="size-7 rounded-md"
        onClick={() => api.toggleMax()}
      >
        <SquareIcon size={max ? 9 : 11} />
      </IconButton>
      <IconButton
        label={t("window.close")}
        size="sm"
        variant="ghost"
        className="size-7 rounded-md hover:bg-danger-solid hover:text-white-6"
        onClick={() => api.close()}
      >
        <XIcon size="sm" />
      </IconButton>
    </div>
  );
}
