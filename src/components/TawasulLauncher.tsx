"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/types";

function IPhonePharmaMark() {
  return (
    <svg viewBox="0 0 76 104" role="img" aria-hidden="true" className="tawasul-launcher-device">
      <defs>
        <linearGradient id="tawasul-titanium" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f8fafc" /><stop offset=".18" stopColor="#94a3b8" />
          <stop offset=".42" stopColor="#ffffff" /><stop offset=".68" stopColor="#64748b" /><stop offset="1" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id="tawasul-glass" x1="0" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor="#173f70" /><stop offset=".55" stopColor="#0a2342" /><stop offset="1" stopColor="#06162c" />
        </linearGradient>
        <linearGradient id="tawasul-screen-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" stopOpacity=".34" /><stop offset="1" stopColor="#d4af37" stopOpacity=".10" />
        </linearGradient>
        <filter id="tawasul-device-shadow" x="-50%" y="-30%" width="200%" height="180%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="3" /><feOffset dy="3" />
          <feComponentTransfer><feFuncA type="linear" slope=".28" /></feComponentTransfer>
          <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter="url(#tawasul-device-shadow)">
        <rect x="7" y="2.5" width="62" height="99" rx="15" fill="url(#tawasul-titanium)" />
        <rect x="9" y="4.5" width="58" height="95" rx="13.5" fill="#101827" />
        <rect x="11.5" y="7" width="53" height="90" rx="11" fill="url(#tawasul-glass)" />
        <path d="M12 18 Q12 8 23 8 H55 Q64 8 64 19 V44 Q40 29 12 48Z" fill="url(#tawasul-screen-glow)" />
        <rect x="28" y="9.5" width="20" height="5" rx="2.5" fill="#020617" /><circle cx="45" cy="12" r="1" fill="#263c56" />
        <text x="38" y="34" textAnchor="middle" fill="#dbeafe" fontSize="5.4" fontWeight="700" letterSpacing=".9">PHARMA</text>
        <text x="38" y="45" textAnchor="middle" fill="#ffffff" fontSize="8.2" fontWeight="800">تواصل</text>
        <rect x="19" y="52" width="31" height="12" rx="5" fill="#e0f2fe" /><path d="M25 58h17" stroke="#164e8f" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="26" y="68" width="31" height="12" rx="5" fill="#164e8f" stroke="#60a5fa" strokeOpacity=".45" strokeWidth=".6" />
        <path d="M32 74h17" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="38" cy="88.5" r="2.3" fill="none" stroke="#d4af37" strokeWidth="1" />
        <path d="M11.5 25h1.1M11.5 31h1.1M63.4 27h1.1" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M16 9 Q13 12 13 19 V79" fill="none" stroke="#ffffff" strokeOpacity=".24" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function TawasulLauncher({ locale }: { locale: Locale }) {
  const [unread, setUnread] = useState(0);
  const ar = locale === "ar";
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const response = await fetch("/api/tawasul/conversations", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (live) setUnread((data.conversations ?? []).reduce((sum: number, item: { unread_count?: number }) => sum + Math.max(0, Number(item.unread_count) || 0), 0));
      } catch {
        // Keep the launcher available if the network is temporarily unavailable.
      }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { live = false; window.clearInterval(timer); };
  }, []);

  return (
    <Link
      href={"/" + locale + "/tawasul"}
      className="tawasul-global-launcher"
      aria-label={(ar ? "فتح تطبيق تواصل Pharma" : "Open Pharma Tawasul") + (unread ? (ar ? "، " : ", ") + unread + (ar ? " رسائل غير مقروءة" : " unread messages") : "")}
      title={ar ? "تواصل Pharma" : "Pharma Tawasul"}
      data-testid="tawasul-global-launcher"
    >
      <span className="tawasul-launcher-halo" />
      <IPhonePharmaMark />
      <span className="tawasul-launcher-caption">تواصل</span>
      {unread > 0 ? <span className="tawasul-launcher-unread">{unread > 99 ? "99+" : unread}</span> : null}
    </Link>
  );
}
