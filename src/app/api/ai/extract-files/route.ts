import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/session";
import { getBackendBaseUrl } from "@/lib/api-client";
import { hasPermission } from "@/lib/rbac";

export async function POST(request: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session.permissions, "module:write")) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const formData = await request.formData();
    const files = formData.getAll("files");
    if (files.length === 0) {
      return NextResponse.json(
        { message: "Please select at least one file." },
        { status: 400 },
      );
    }

    const upstreamForm = new FormData();
    for (const entry of files) {
      if (entry instanceof File) {
        upstreamForm.append("files", entry, entry.name);
      }
    }

    const baseUrl = getBackendBaseUrl();
    const targetUrl = `${baseUrl}/api/ai/extract-files`;

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(targetUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: upstreamForm,
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      if (targetUrl.includes("://localhost:")) {
        upstreamRes = await fetch(targetUrl.replace("://localhost:", "://127.0.0.1:"), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: upstreamForm,
          signal: AbortSignal.timeout(30000),
        });
      } else {
        return NextResponse.json(
          { message: "Unable to reach the workspace service right now." },
          { status: 503 },
        );
      }
    }

    const payload = await upstreamRes.json().catch(() => ({}));
    return NextResponse.json(payload, { status: upstreamRes.status });
  } catch (err) {
    return NextResponse.json(
      {
        message: err instanceof Error ? err.message : "Failed to process uploaded files.",
      },
      { status: 500 },
    );
  }
}
