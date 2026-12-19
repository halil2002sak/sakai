// geometri4/model/araclar.ts — araç tanımları, renk paleti, varsayılanlar
import { MousePointer2, PenLine, Square, Circle, Type, Eraser, Combine, PaintBucket, Minus, ArrowUpRight } from "lucide-react";

export type Arac = "select" | "rect" | "ellipse" | "text" | "line" | "arrow" | "pen" | "eraser" | "bina" | "boya";

/** araç çubuğu için ikon + ad + kısayol */
export const GRUPLAR: { ad: string; araclar: { id: Arac; ad: string; tus: string; ikon: React.ReactNode }[] }[] = [
  { ad: "Seçim", araclar: [{ id: "select", ad: "Seç", tus: "V", ikon: <MousePointer2 size={16} /> }] },
  { ad: "Metin", araclar: [{ id: "text", ad: "Metin", tus: "T", ikon: <Type size={16} /> }] },
  {
    ad: "Şekiller",
    araclar: [
      { id: "rect", ad: "Dikdörtgen", tus: "R", ikon: <Square size={16} /> },
      { id: "ellipse", ad: "Elips", tus: "E", ikon: <Circle size={16} /> },
      { id: "line", ad: "Çizgi", tus: "L", ikon: <Minus size={16} /> },
      { id: "arrow", ad: "Ok", tus: "A", ikon: <ArrowUpRight size={16} /> },
    ],
  },
  { ad: "Kalem", araclar: [{ id: "pen", ad: "Serbest çizgi", tus: "P", ikon: <PenLine size={16} /> }] },
  { ad: "Şekil Oluşturucu", araclar: [{ id: "bina", ad: "Şekil Oluşturucu", tus: "B", ikon: <Combine size={16} /> }] },
  { ad: "Boya", araclar: [{ id: "boya", ad: "Boya kovası", tus: "F", ikon: <PaintBucket size={16} /> }] },
  { ad: "Sil", araclar: [{ id: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={16} /> }] },
];

export const PALETTE = ["#1b1b19", "#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#7c7972"];
/** çizim için varsayılan stil: dolgu yok, ince çizgi (tasarım sistemiyle uyumlu) */
export const VARSAYILAN_RENK = "#1b1b19";
export const VARSAYILAN_KALINLIK = 2;
