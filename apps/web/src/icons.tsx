// icons.tsx - hazir ikon paketi (lucide). logo bize ait.
import {
  Plus as LPlus,
  X as LX,
  Trash2 as LTrash,
  Settings2 as LSettings,
  ArrowUp as LSend,
  Image as LImage,
  Video as LVideo,
  AudioLines as LAudio,
  ScrollText as LLog,
  PanelLeft as LPanel,
  Search as LSearch,
  Sparkles as LSpark,
  Check as LCheck,
} from "lucide-react";

type P = { size?: number; className?: string };

const s = 1.7;

export function Logo({ size = 22 }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6c3-1.2 15-1.2 18 0" />
      <path d="M5 10h14" />
      <path d="M7 7.2V20M17 7.2V20" />
      <path d="M5 20h14" />
    </svg>
  );
}

export function Plus({ size = 16 }: P) {
  return <LPlus size={size} strokeWidth={s} />;
}

export function Close({ size = 16 }: P) {
  return <LX size={size} strokeWidth={s} />;
}

export function Trash({ size = 14 }: P) {
  return <LTrash size={size} strokeWidth={s} />;
}

export function Settings({ size = 16 }: P) {
  return <LSettings size={size} strokeWidth={s} />;
}

export function Send({ size = 16 }: P) {
  return <LSend size={size} strokeWidth={s} />;
}

export function ImageIcon({ size = 15 }: P) {
  return <LImage size={size} strokeWidth={s} />;
}

export function VideoIcon({ size = 15 }: P) {
  return <LVideo size={size} strokeWidth={s} />;
}

export function AudioIcon({ size = 15 }: P) {
  return <LAudio size={size} strokeWidth={s} />;
}

export function LogIcon({ size = 15 }: P) {
  return <LLog size={size} strokeWidth={s} />;
}

export function PanelIcon({ size = 16 }: P) {
  return <LPanel size={size} strokeWidth={s} />;
}

export function Search({ size = 15 }: P) {
  return <LSearch size={size} strokeWidth={s} />;
}

export function Spark({ size = 14 }: P) {
  return <LSpark size={size} strokeWidth={s} />;
}

export function Check({ size = 14 }: P) {
  return <LCheck size={size} strokeWidth={s} />;
}
