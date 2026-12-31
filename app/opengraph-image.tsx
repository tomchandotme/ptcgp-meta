import { ImageResponse } from "next/og";
import { getPageData } from "@/utils/crawler";
import { formatNumber, parseSetInfo } from "@/utils/utils";

export const alt = "PTCGP Meta — Pokémon TCG Pocket Tournament Meta";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";
export const revalidate = 3600;

export default async function OpenGraphImage() {
  let setTitle = "Current Competitive Meta";
  let setCodeLabel = "POKÉMON TCG POCKET";
  let statsLine =
    "Live tournament deck shares, Wilson win rates, and finish rates";
  let topDecks: Array<{
    deck: string;
    share: string;
    wr: string;
  }> = [];

  try {
    const data = await getPageData({ includeChampions: false });
    const info = parseSetInfo(data.set);
    if (info?.name) setTitle = info.name;
    if (info?.code) setCodeLabel = `POKÉMON TCG POCKET · SET ${info.code}`;
    const parts = [
      info?.tournaments != null
        ? `${formatNumber(info.tournaments)} tournaments`
        : null,
      info?.players != null ? `${formatNumber(info.players)} players` : null,
      info?.matches != null ? `${formatNumber(info.matches)} matches` : null,
    ].filter(Boolean);
    if (parts.length > 0) statsLine = parts.join(" · ");

    topDecks = data.rows.slice(0, 4).map((row) => ({
      deck: row.deck,
      share: row.sharePercent != null ? `${row.sharePercent.toFixed(1)}%` : "-",
      wr: row.winPercent != null ? `${row.winPercent.toFixed(1)}%` : "-",
    }));
  } catch {
    // Render static fallback card when upstream Limitless is unreachable.
  }

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#1a1520",
        color: "#f2f0f5",
        padding: "56px 64px",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              fontSize: "20px",
              fontWeight: 700,
              letterSpacing: "0.18em",
              color: "#d4b44a",
            }}
          >
            {setCodeLabel}
          </div>
          <div
            style={{
              display: "flex",
              gap: "8px",
              fontSize: "24px",
              fontWeight: 700,
              letterSpacing: "0.12em",
              color: "#f2f0f5",
            }}
          >
            <span>PTCGP</span>
            <span style={{ color: "#d4b44a" }}>META</span>
          </div>
        </div>

        <div
          style={{
            fontSize: "62px",
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
          }}
        >
          {setTitle}
        </div>

        <div style={{ fontSize: "24px", color: "#a8a1b5" }}>{statsLine}</div>
      </div>

      {topDecks.length > 0 ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            background: "#221c2a",
            border: "1px solid #3a3344",
            borderRadius: "16px",
            padding: "24px 28px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: "16px",
              letterSpacing: "0.14em",
              color: "#a8a1b5",
              textTransform: "uppercase",
            }}
          >
            <span>Top decks by meta share</span>
            <span>Share · Win rate</span>
          </div>
          {topDecks.map((item, idx) => (
            <div
              key={item.deck}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "8px",
                borderTop: idx === 0 ? "none" : "1px solid #3a3344",
                fontSize: "24px",
              }}
            >
              <div style={{ display: "flex", gap: "14px", fontWeight: 600 }}>
                <span style={{ color: "#d4b44a" }}>#{idx + 1}</span>
                <span>{item.deck}</span>
              </div>
              <div style={{ display: "flex", gap: "24px", color: "#6b93e0" }}>
                <span>{item.share}</span>
                <span style={{ color: "#f2f0f5" }}>{item.wr}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "18px",
          color: "#a8a1b5",
        }}
      >
        <span>Data from Limitless TCG</span>
        <span>ptcg-pocket-meta.vercel.app</span>
      </div>
    </div>,
    { ...size },
  );
}
