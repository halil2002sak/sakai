// tabs/ApiTab.tsx - yerel API ayarlari ve ornek istek.
import { ApiView } from "../api-view";
import { Bolum, Sayfa } from "../layout";

export function ApiTab(props: { gateway: string; acik: boolean; t: (k: string) => string }) {
  return (
    <Sayfa>
      <Bolum baslik={props.t("tab.api")} aciklama={props.t("api.local")}>
        <ApiView gateway={props.gateway} acik={props.acik} t={props.t} />
      </Bolum>
    </Sayfa>
  );
}
