import { NextResponse } from "next/server";

const ALLOWED_HOSTS = [
    "desustream.net",
    "odcdn.com",
    "vidhide.com",
    "ondesuhd.com",
    "otakudesu.blog",
    "otakuwatch6.com",
    "desustream.com",
]; // whitelist, jangan dihapus (cegah SSRF / open proxy)

export const maxDuration = 15;

export async function GET(request) {
    const raw = new URL(request.url).searchParams.get("url");

    let target;
    try {
        target = new URL(raw);
    } catch {
        return NextResponse.json({ error: "bad url" }, { status: 400 });
    }

    const hostOk = ALLOWED_HOSTS.some(
        (h) => target.hostname === h || target.hostname.endsWith("." + h)
    );
    if (target.protocol !== "https:" || !hostOk) {
        return NextResponse.json({ error: "host not allowed" }, { status: 403 });
    }

    try {
        const res = await fetch(target, {
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
                Referer: target.origin + "/",
                Accept: "text/html,*/*",
            },
            redirect: "follow",
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
        });
        if (res.status === 403 || res.status === 429 || res.status === 503) {
    return NextResponse.json({ error: "upstream blocked" }, { status: 502 });
}

        const type = res.headers.get("content-type") || "";
        if (!type.includes("text/html")) {
            return new Response(null, { status: 415 });
        }

        let html = await res.text();

        // buang CSP yang ditanam lewat <meta>
        html = html.replace(
            /<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi,
            ""
        );

        // supaya path relatif (/js/app.js, dll) tetap mengarah ke server asli
        const base = `<base href="${res.url}">`;
        html = /<head[^>]*>/i.test(html)
            ? html.replace(/<head[^>]*>/i, (m) => m + base)
            : base + html;

        // header dibuat baru, jadi X-Frame-Options & CSP asli tidak ikut
        return new Response(html, {
            status: res.status,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
            },
        });
    } catch {
        return NextResponse.json({ error: "fetch failed" }, { status: 502 });
    }
}