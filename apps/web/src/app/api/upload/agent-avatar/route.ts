import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { getCreatorSession } from "@/lib/session";

const UPLOAD_ROOT = path.join(process.cwd(), "../../data/uploads/avatars");
const MAX_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "File must be an image" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be 2 MB or smaller" }, { status: 400 });
  }

  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : "jpg";

  const hash = createHash("sha256")
    .update(`${creator.id}-${Date.now()}-${file.name}`)
    .digest("hex")
    .slice(0, 12);

  const filename = `${creator.id}-${hash}.${ext}`;
  await mkdir(UPLOAD_ROOT, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_ROOT, filename), buffer);

  return NextResponse.json({
    url: `/api/agent-avatar/${filename}`,
  });
}
