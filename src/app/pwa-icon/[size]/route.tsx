import { ImageResponse } from "next/og";

// App icons for the home screen. `maskable` has extra padding so Android can crop it to any shape.
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const maskable = size === "maskable";
  const px = maskable ? 512 : size === "192" ? 192 : size === "512" ? 512 : 0;
  if (!px) return new Response("Not found", { status: 404 });
  const inner = maskable ? px * 0.56 : px * 0.7;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#18181b", borderRadius: maskable ? 0 : px * 0.22 }}>
        <div style={{ width: inner, height: inner, borderRadius: "50%", background: "#22c55e", display: "flex", alignItems: "center", justifyContent: "center", color: "#052e16", fontSize: inner * 0.46, fontWeight: 800 }}>
          Rp
        </div>
      </div>
    ),
    { width: px, height: px, headers: { "Cache-Control": "public, max-age=31536000, immutable" } },
  );
}
