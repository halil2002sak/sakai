// icons.tsx - hazir ikon paketi (lucide). logo bize ait.
import { APP_NAME } from "./brand";
import {
  Plus as LPlus,
  X as LX,
  Trash2 as LTrash,
  Settings2 as LSettings,
  Settings2 as LSettings2,
  ArrowUp as LSend,
  Image as LImage,
  Video as LVideo,
  AudioLines as LAudio,
  ScrollText as LLog,
  PanelLeft as LPanel,
  PanelLeftClose as LPanelClose,
  PanelLeftOpen as LPanelOpen,
  Search as LSearch,
  Sparkles as LSpark,
  Check as LCheck,
  Minus as LMinus,
  Square as LSquare,
  ChevronDown as LChevronDown,
  MoreHorizontal as LMore,
  MessageSquare as LChat,
  User as LUser,
  Languages as LLang,
  Boxes as LBoxes,
  Plug as LPlug,
  ArrowLeft as LArrowLeft,
  ArrowRight as LArrowRight,
  ExternalLink as LExternalLink,
  Globe as LGlobe,
  Lock as LLock,
  RotateCw as LRotate,
  Archive as LArchive,
  ArchiveRestore as LArchiveRestore,
  Copy as LCopy,
  Info as LInfo,
  Terminal as LTerminal,
  House as LHouse,
  File as LFile,
  Folder as LFolder,
  FolderOpen as LFolderOpen,
  Save as LSave,
  PenLine as LPen,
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

// ana logo: iki zitt yaydan olusan dairesel S markasi (currentColor).
const S_YOL =
  "M 8.5 55 C 10.5 29 30.5 9 56.5 9 C 76.5 9 90.5 19 95.5 35 C 82.5 21 62.5 23 46.5 34 C 34.5 42 24.5 51 8.5 55 Z";

export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 104 104"
      className={className}
      aria-label={APP_NAME}
      role="img"
      aria-hidden={false}
    >
      <g fill="currentColor">
        <path d={S_YOL} />
        <path d={S_YOL} transform="rotate(180 52 52)" />
      </g>
    </svg>
  );
}

// marka kilidi: saf serif kelime logosu + dugum noktasi (ikon ayri: app ikonu/tray).
export function Wordmark({ width = 88, className }: { width?: number; className?: string }) {
  const yazi = Math.round((width / 88) * 25);
  const nokta = Math.max(3, Math.round((width / 88) * 4.5));
  return (
    <span
      className={className ? `kelime-logo ${className}` : "kelime-logo"}
      role="img"
      aria-label={APP_NAME}
    >
      <span className="kelime-yazi" style={{ fontSize: yazi }} aria-hidden>
        {APP_NAME}
      </span>
      <span
        className="kelime-nokta"
        style={{ width: nokta, height: nokta, marginBottom: Math.max(1, Math.round(yazi * 0.12)) }}
        aria-hidden
      />
    </span>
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

export function PanelClose({ size = 16 }: P) {
  return <LPanelClose size={size} strokeWidth={s} />;
}

export function PanelOpen({ size = 16 }: P) {
  return <LPanelOpen size={size} strokeWidth={s} />;
}

export function Minus({ size = 14 }: P) {
  return <LMinus size={size} strokeWidth={s} />;
}

export function Square({ size = 11 }: P) {
  return <LSquare size={size} strokeWidth={s} />;
}

export function ChevronDown({ size = 14 }: P) {
  return <LChevronDown size={size} strokeWidth={s} />;
}

export function More({ size = 15 }: P) {
  return <LMore size={size} strokeWidth={s} />;
}

export function ChatIcon({ size = 15 }: P) {
  return <LChat size={size} strokeWidth={s} />;
}

export function UserIcon({ size = 15 }: P) {
  return <LUser size={size} strokeWidth={s} />;
}

export function LangIcon({ size = 15 }: P) {
  return <LLang size={size} strokeWidth={s} />;
}

export function Boxes({ size = 15 }: P) {
  return <LBoxes size={size} strokeWidth={s} />;
}

export function Plug({ size = 15 }: P) {
  return <LPlug size={size} strokeWidth={s} />;
}

export function ArrowLeft({ size = 15 }: P) {
  return <LArrowLeft size={size} strokeWidth={s} />;
}

export function ArrowRight({ size = 15 }: P) {
  return <LArrowRight size={size} strokeWidth={s} />;
}

export function ExternalLink({ size = 15 }: P) {
  return <LExternalLink size={size} strokeWidth={s} />;
}

export function Globe({ size = 15 }: P) {
  return <LGlobe size={size} strokeWidth={s} />;
}

export function Lock({ size = 15 }: P) {
  return <LLock size={size} strokeWidth={s} />;
}

export function RotateCw({ size = 15 }: P) {
  return <LRotate size={size} strokeWidth={s} />;
}

export function Archive({ size = 15 }: P) {
  return <LArchive size={size} strokeWidth={s} />;
}

export function ArchiveRestore({ size = 15 }: P) {
  return <LArchiveRestore size={size} strokeWidth={s} />;
}

export function Copy({ size = 14 }: P) {
  return <LCopy size={size} strokeWidth={s} />;
}

export function InfoIcon({ size = 15 }: P) {
  return <LInfo size={size} strokeWidth={s} />;
}

export function FolderIcon({ size = 14 }: P) {
  return <LFolder size={size} strokeWidth={s} />;
}

export function FolderOpenIcon({ size = 14 }: P) {
  return <LFolderOpen size={size} strokeWidth={s} />;
}

export function SaveIcon({ size = 14 }: P) {
  return <LSave size={size} strokeWidth={s} />;
}

export function FileIcon({ size = 14 }: P) {
  return <LFile size={size} strokeWidth={s} />;
}

export function HomeIcon({ size = 14 }: P) {
  return <LHouse size={size} strokeWidth={s} />;
}

export function TerminalIcon({ size = 14 }: P) {
  return <LTerminal size={size} strokeWidth={s} />;
}

export function PenIcon({ size = 15 }: P) {
  return <LPen size={size} strokeWidth={s} />;
}

export function Settings2Icon({ size = 15 }: P) {
  return <LSettings2 size={size} strokeWidth={s} />;
}
