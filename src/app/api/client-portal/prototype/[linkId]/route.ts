import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireProjectParticipant } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/api";

export async function GET(
  _req: Request,
  context: { params: Promise<{ linkId: string }> }
) {
  try {
    const { linkId } = await context.params;
    const db = await ensureDbReady();

    const [link] = await db
      .select()
      .from(schema.projectLinks)
      .where(eq(schema.projectLinks.id, linkId))
      .limit(1);

    if (!link) return jsonError("Prototype not found", 404);

    const { role } = await requireProjectParticipant(link.projectId);
    if (role === "client" && !link.clientVisible) {
      return jsonError("Prototype is hidden by the studio", 403);
    }

    const upstream = await fetch(link.url, {
      headers: {
        "User-Agent": "LedgerOS-Prototype-Viewer/1.0",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });

    const contentType = upstream.headers.get("content-type") || "text/html; charset=utf-8";
    const origin = new URL(link.url).origin;

    if (contentType.includes("text/html")) {
      let html = await upstream.text();
      const baseTag = `<base href="${origin}/">`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${baseTag}`);
      } else {
        html = `${baseTag}\n${html}`;
      }
      return new Response(html, {
        status: upstream.status,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Frame-Options": "SAMEORIGIN",
          "Cache-Control": "no-store",
        },
      });
    }

    const buf = await upstream.arrayBuffer();
    return new Response(buf, {
      status: upstream.status,
      headers: {
        "Content-Type": contentType,
        "X-Frame-Options": "SAMEORIGIN",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
