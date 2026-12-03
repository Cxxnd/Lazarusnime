"use client";

import { useState, useEffect, useMemo, useRef } from "react";

// host yang memblokir iframe -> langsung lewat proxy
const PROXY_HOSTS = [
    "desustream.net",
    "odcdn.com",
    "vidhide.com",
    "ondesuhd.com",
    "otakudesu.blog",
    "otakuwatch6.com",
    "desustream.com",
];

const needsProxy = (url) => {
    try {
        const h = new URL(url).hostname;
        return PROXY_HOSTS.some((p) => h === p || h.endsWith("." + p));
    } catch {
        return false;
    }
};

const PROXY_BASE = process.env.NEXT_PUBLIC_PROXY_URL || "/api/embed-proxy";

const proxied = (url) => `${PROXY_BASE}?url=${encodeURIComponent(url)}`;

export default function VideoPlayer({ streamServers = [] }) {
    const iframeRef = useRef(null);
    const cache = useRef(new Map()); // serverPath -> url

    /* ================= FULLSCREEN ORIENTATION ================= */
    useEffect(() => {
        const handleFullscreen = () => {
            if (!screen.orientation?.lock) return;

            if (document.fullscreenElement) {
                screen.orientation.lock("landscape").catch(() => {});
            } else {
                screen.orientation.lock("portrait").catch(() => {});
            }
        };

        document.addEventListener("fullscreenchange", handleFullscreen);
        return () =>
            document.removeEventListener("fullscreenchange", handleFullscreen);
    }, []);

    /* ================= GROUP SERVER ================= */
    const grouped = useMemo(() => {
        const map = {};

        if (!Array.isArray(streamServers)) return map;

        streamServers.forEach((q) => {
            if (!Array.isArray(q.serverList)) return;

            map[q.title] = q.serverList.map((srv) => ({
                id: srv.href,
                name: srv.title,
            }));
        });

        return map;
    }, [streamServers]);

    const qualities = Object.keys(grouped);

    /* ================= STATE ================= */
    const [currentQuality, setCurrentQuality] = useState(null);
    const [currentServer, setCurrentServer] = useState(null);
    const [streamUrl, setStreamUrl] = useState("");
    // "loading" | "ready" | "error"
    const [status, setStatus] = useState("loading");
    const [forceProxy, setForceProxy] = useState(false);

    /* ================= INIT DEFAULT (JALAN SEKALI) ================= */
    useEffect(() => {
        if (currentQuality === null && qualities.length > 0) {
            setCurrentQuality(qualities[0]);
            setCurrentServer(grouped[qualities[0]][0]?.id ?? null);
        }
    }, [qualities, grouped, currentQuality]);

    /* ================= FETCH STREAM ================= */
    useEffect(() => {
        if (!currentServer) return;

        let cancelled = false;
        setStreamUrl("");
        setStatus("loading");
        setForceProxy(false); // reset toggle tiap ganti server

        (async () => {
            if (cache.current.has(currentServer)) {
                setStreamUrl(cache.current.get(currentServer));
                setStatus("ready");
                return;
            }

            try {
                const res = await fetch(
                    `/api/stream?path=${encodeURIComponent(currentServer)}`,
                    { cache: "no-store" },
                );
                const json = await res.json();
                if (cancelled) return;

                const url =
                    json?.data?.url || json?.data?.iframe || json?.url || "";

                if (!url) {
                    console.error("URL stream kosong", json);
                    setStatus("error");
                    return;
                }

                cache.current.set(currentServer, url);
                setStreamUrl(url);
                setStatus("ready");
            } catch (err) {
                if (cancelled) return;
                console.error("Gagal load stream:", err);
                setStatus("error");
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [currentServer]);

    /* ================= COBA SERVER LAIN ================= */
    const tryNextServer = () => {
        const list = grouped[currentQuality] ?? [];
        if (list.length === 0) return;
        const idx = list.findIndex((s) => s.id === currentServer);
        const next = list[(idx + 1) % list.length];
        if (next) setCurrentServer(next.id);
    };

    const iframeSrc =
        forceProxy || needsProxy(streamUrl) ? proxied(streamUrl) : streamUrl;

    /* ================= RENDER ================= */
    return (
        <div className="w-full space-y-6">
            {/* VIDEO */}
            <div className="w-full aspect-video rounded-lg overflow-hidden bg-black">
                {status === "ready" && streamUrl ? (
                    <iframe
                        key={`${currentServer}-${forceProxy}`}
                        ref={iframeRef}
                        src={iframeSrc}
                        allow="fullscreen"
                        allowFullScreen
                        className="w-full h-full"
                    />
                ) : status === "error" ? (
                    <div className="text-white flex flex-col gap-3 justify-center items-center h-full p-4 text-center text-sm">
                        <p>Gagal memuat server ini.</p>
                        <button
                            onClick={tryNextServer}
                            className="px-4 py-2 rounded-lg bg-gray-700"
                        >
                            Coba server lain
                        </button>
                    </div>
                ) : (
                    <div className="text-white flex justify-center items-center h-full">
                        Loading...
                    </div>
                )}
            </div>

            {/* AKSI CADANGAN */}
            {streamUrl && (
                <div className="flex gap-2 flex-wrap">
                    <button
                        onClick={() => setForceProxy((v) => !v)}
                        className="px-4 py-2 rounded-lg bg-gray-700 text-sm text-white"
                    >
                        {forceProxy ? "Matikan proxy" : "Coba lewat proxy"}
                    </button>
                    {/* <a
                        href={streamUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-lg bg-gray-700 text-sm text-white"
                    >
                        Buka di tab baru
                    </a> */}
                    {/* <button
                        onClick={tryNextServer}
                        className="px-4 py-2 rounded-lg bg-gray-700 text-sm text-white"
                    >
                        Server lain
                    </button> */}
                </div>
            )}

            {/* RESOLUSI */}
            <div className="flex gap-2 flex-wrap">
                {qualities.map((q) => (
                    <button
                        key={q}
                        onClick={() => {
                            if (q === currentQuality) return;
                            setCurrentQuality(q);
                            setCurrentServer(grouped[q][0]?.id ?? null);
                        }}
                        className={`px-4 py-2 rounded-lg text-sm ${
                            currentQuality === q
                                ? "bg-blue-600 text-white"
                                : "bg-gray-800 text-gray-300"
                        }`}
                    >
                        {q}
                    </button>
                ))}
            </div>

            {/* SERVER */}
            <div className="flex flex-wrap gap-2">
                {grouped[currentQuality]?.map((srv, i) => (
                    <button
                        key={i}
                        onClick={() => {
                            if (srv.id === currentServer) return;
                            setCurrentServer(srv.id);
                        }}
                        className={`px-4 py-2 rounded-lg border text-sm ${
                            currentServer === srv.id
                                ? "bg-blue-500 border-blue-400 text-white"
                                : "bg-gray-800 border-gray-700 text-gray-300"
                        }`}
                    >
                        {srv.name}
                    </button>
                ))}
            </div>
        </div>
    );
}
