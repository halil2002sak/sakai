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
      <rect x="3" y="3" width="18" height="18" rx="6" />
      <path d="M16 8.7c-.5-1.4-2-2.1-4-2.1s-3.8.9-3.8 2.6c0 1.6 1.6 2.2 3.8 2.6s3.8 1 3.8 2.6c0 1.7-1.8 2.6-3.8 2.6s-3.5-.7-4-2.1" />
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
