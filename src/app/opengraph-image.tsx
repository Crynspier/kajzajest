import { ImageResponse } from "next/og";

export const alt = "Kajzajest - Studentski restoran Varaždin uživo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          backgroundColor: "#0e0e0d",
          color: "#f2efe9",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              backgroundColor: "rgba(47, 125, 82, 0.22)",
              border: "2px solid rgba(114, 227, 164, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#72e3a4",
              fontSize: "28px",
              fontWeight: 700,
            }}
          >
            K
          </div>
          <span
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#f2efe9",
            }}
          >
            Kajzajest
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "#f2efe9",
            }}
          >
            Menza Varaždin uživo
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#a09a90",
              maxWidth: "880px",
            }}
          >
            Stanje redova za Red 1 i Red 2, aktivni termini narudžbi, ponuda na
            pultu i tjedni SCVZ jelovnik.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid #272521",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#72e3a4",
          }}
        >
          <span>Studentski restoran Varaždin</span>
          <span style={{ color: "#6e6960" }}>kajzajest.vercel.app</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
