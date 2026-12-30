// Small building blocks styled with Tailwind, so screens stay short.
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(" ");
export { cx };

export const IC = {
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  up: "M12 16V4M7 9l5-5 5 5M5 20h14",
  dl: "M12 4v12M7 11l5 5 5-5M5 20h14",
  sync: "M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5",
  out: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  filter: "M3 5h18M6 12h12M10 19h4",
  home: "M3 10.5 12 3l9 7.5V21H3z",
  signals: "M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16M5 19h.01",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
};
export const Icon = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { pri?: boolean; sm?: boolean; del?: boolean };
export const Btn = ({ pri, sm, del, className, ...p }: BtnProps) => (
  <button {...p} className={cx(
    "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border font-semibold",
    "disabled:cursor-not-allowed disabled:opacity-45 disabled:grayscale",
    sm ? "min-h-8 px-2.5 text-[12.5px]" : "min-h-10 px-3.5 text-[13px]",
    pri ? "border-transparent bg-acc text-white hover:brightness-110"
      : del ? "border-line bg-card text-warn hover:border-warn hover:bg-warn hover:text-white"
      : "border-line bg-card text-ink hover:bg-soft",
    className)} />
);
export const IBtn = ({ on, info, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; info?: boolean }) => (
  <button {...p} className={cx(
    "inline-flex size-[34px] flex-none cursor-pointer items-center justify-center rounded-lg border p-0 text-[15px] disabled:cursor-not-allowed disabled:opacity-45",
    on ? "border-acc bg-acc2" : "border-line bg-card hover:bg-soft", info && "font-serif font-bold", className)} />
);
export const Link = ({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={cx("cursor-pointer border-0 bg-transparent p-0 text-left font-semibold text-ink underline decoration-line underline-offset-[3px] hover:text-acc", className)} />
);
export const Card = ({ children, className, dis }: { children: ReactNode; className?: string; dis?: boolean }) => (
  <section className={cx("mb-[18px] rounded-[14px] border border-line bg-card p-5", dis && "pointer-events-none opacity-50 grayscale", className)}>{children}</section>
);
export const CardHead = ({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) => (
  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
    <div><h2 className="m-0 text-base font-semibold">{title}</h2>{sub && <span className="text-xs text-mut">{sub}</span>}</div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);
export const Note = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cx("text-xs text-mut", className)}>{children}</span>
);
export const Tag = ({ children, tone, title }: { children: ReactNode; tone?: "g" | "a"; title?: string }) => (
  <span title={title} className={cx("inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold",
    tone === "g" ? "bg-green-100 text-green-800" : tone === "a" ? "bg-amber-100 text-amber-800" : "bg-acc2 text-accink")}>{children}</span>
);
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><label>{label}</label>{children}</div>
);
export const Select = ({ options, any, value, onChange, ...p }: Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & {
  options: [string, string][]; any?: string; onChange: (v: string) => void;
}) => (
  <select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
    {any !== undefined && <option value="">{any}</option>}
    {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
  </select>
);
export const Seg = ({ value, options, onChange, label }: { value: string; options: [string, string][]; onChange: (v: string) => void; label: string }) => (
  <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-line">
    {options.map(([k, l]) => (
      <button key={k} onClick={() => onChange(k)} className={cx("min-h-10 cursor-pointer border-0 px-3.5 text-[13px] font-semibold",
        value === k ? "bg-acc2 text-accink" : "bg-card hover:bg-soft")}>{l}</button>
    ))}
  </div>
);
export const Stat = ({ label, value, dis }: { label: string; value: ReactNode; dis?: boolean }) => (
  <div className="rounded-xl border border-line bg-card p-4">
    <span className="text-[12.5px] text-mut">{label}</span>
    <b className={cx("block text-[26px] leading-tight font-bold", dis && "text-mut")}>{value}</b>
  </div>
);
export const Table = ({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) => (
  <div className="overflow-auto rounded-xl border border-line">
    <table className="w-full border-collapse text-[13px]">
      <thead><tr>{head.map((h, i) => <th key={i} className="whitespace-nowrap border-b border-line bg-soft px-3 py-2.5 text-left text-xs font-semibold text-mut">{h}</th>)}</tr></thead>
      <tbody className="[&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_tr:last-child_td]:border-b-0">{children}</tbody>
    </table>
    {empty}
  </div>
);
export const Empty = ({ children, cols }: { children: ReactNode; cols: number }) => (
  <tr><td colSpan={cols} className="!py-8 text-center text-mut">{children}</td></tr>
);
export const Overlay = ({ children, side, onClose }: { children: ReactNode; side?: boolean; onClose: () => void }) => (
  <div className={cx("fixed inset-0 z-40 flex bg-slate-900/40", side ? "justify-end" : "items-center justify-center p-4")}
    onMouseDown={(e) => e.target === e.currentTarget && onClose()}>{children}</div>
);
export const Drawer = ({ label, children, onClose }: { label: string; children: ReactNode; onClose: () => void }) => (
  <Overlay side onClose={onClose}>
    <aside role="dialog" aria-label={label} className="flex h-full w-[440px] max-w-full flex-col gap-4 overflow-auto bg-card p-6 shadow-xl [&>*]:flex-shrink-0">{children}</aside>
  </Overlay>
);
export const Modal = ({ title, sub, onClose, children, foot, wide }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; foot: ReactNode; wide?: boolean }) => (
  <Overlay onClose={onClose}>
    <div role="dialog" aria-label={title} className={cx("max-h-full w-full overflow-auto rounded-2xl bg-card shadow-xl", wide ? "max-w-[900px]" : "max-w-[560px]")}>
      <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
        <div><h2 className="m-0 text-lg font-semibold">{title}</h2>{sub && <Note>{sub}</Note>}</div>
        <IBtn onClick={onClose} aria-label="Close">×</IBtn>
      </div>
      {children}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{foot}</div>
    </div>
  </Overlay>
);
export const Pager = ({ page, pages, per, total, onPage }: { page: number; pages: number; per: number; total: number; onPage: (p: number) => void }) => (
  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-mut">
    <span>Showing {total ? page * per + 1 : 0}–{Math.min(total, page * per + per)} of {total} · up to {per} per view</span>
    <div className="flex gap-2">
      <Btn sm disabled={!page} onClick={() => onPage(page - 1)}>Previous</Btn>
      <Btn sm disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Next</Btn>
    </div>
  </div>
);
export const PerPage = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <label className="m-0 flex items-center gap-2 whitespace-nowrap">Rows per view
    <select className="!w-auto" value={value} onChange={(e) => onChange(+e.target.value)}>
      {[25, 50, 100, 200].map((n) => <option key={n}>{n}</option>)}
    </select>
  </label>
);
