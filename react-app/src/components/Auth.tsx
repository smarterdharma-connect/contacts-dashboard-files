// Google sign-in card.
import { useEffect, useRef } from "react";
import { useApp, onCredential } from "../store";

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || "";

export function Auth() {
  const aerr = useApp((s) => s.aerr);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let tries = 0, t: ReturnType<typeof setTimeout>;
    const draw = () => {
      const g = (window as any).google;
      if (!box.current) return;
      if (!g?.accounts?.id) { if (tries++ < 40) t = setTimeout(draw, 300); return; }
      g.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false });
      g.accounts.id.renderButton(box.current, { theme: "outline", size: "large", text: "signin_with", width: 280 });
    };
    draw();
    return () => clearTimeout(t);
  }, []);
  if (!CLIENT_ID || CLIENT_ID.startsWith("PASTE"))
    return <Shell><h2 className="mt-0 text-lg font-semibold">Setup needed</h2><p>Set VITE_GOOGLE_CLIENT_ID in your .env file. See README.md.</p></Shell>;
  return (
    <Shell>
      <h2 className="mt-0 text-lg font-semibold">Contacts Dashboard</h2>
      <p className="text-xs text-mut">Sign in with your Google account. The owner needs to have added your email first.</p>
      <div id="gbtn" ref={box} className="min-h-11" />
      <p className="mb-0 text-warn">{aerr}</p>
      {import.meta.env.VITE_DEMO && <p className="mb-0 text-xs text-mut">Demo mode: sample data, nothing is saved, no accounts needed.</p>}
    </Shell>
  );
}
const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center p-4"><div className="w-full max-w-sm rounded-[14px] border border-line bg-card p-7">{children}</div></div>
);
