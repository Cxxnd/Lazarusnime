// app/api/embed-check/route.js
import { NextResponse } from "next/server";

// Whitelist host supaya endpoint ini tidak bisa disalahgunakan (SSRF)
const ALLOWED_HOSTS = [
    "desustream.net",
    "odcdn.com",
    "vidhide.com",
    "ondesuhd.com",
    "otakudesu.blog",
    "otakuwatch6.com",
    "desustream.com",
];

export async function GET(request) {
    const raw = new URL(request.url).searchParams.get("url");

    let target;
    try {
        target = new URL(raw);
    } catch {
        return NextResponse.json({ embeddable: false }, { status: 400 });
    }

    const hostOk = ALLOWED_HOSTS.some(
        (h) => target.hostname === h || target.hostname.endsWith("." + h)
    );
    if (target.protocol !== "https:" || !hostOk) {
        return NextResponse.json({ embeddable: false }, { status: 400 });
    }

    try {
        const res = await fetch(target, {
            headers: { "User-Agent": "Mozilla/5.0" },
            redirect: "follow",
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        });

        const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
        const csp = res.headers.get("content-security-policy") || "";
        const frameAncestors = /frame-ancestors\s+([^;]+)/i.exec(csp)?.[1] || "";

        const blocked =
            xfo.includes("deny") ||
            xfo.includes("sameorigin") ||
            (frameAncestors !== "" && !frameAncestors.includes("*"));

        return NextResponse.json({ embeddable: res.ok && !blocked });
    } catch {
        return NextResponse.json({ embeddable: false });
    }
}