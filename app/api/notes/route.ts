import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const FILE_PATH = path.join(process.cwd(), "notes.txt");

function checkAuth(req: NextRequest) {
  const token = req.cookies.get("reviewer_auth")?.value;
  const password = process.env.REVIEWER_PASSWORD || "reviewer123";
  return token === password;
}

export async function GET(req: NextRequest) {
  if (!checkAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    if (!fs.existsSync(FILE_PATH)) fs.writeFileSync(FILE_PATH, "", "utf-8");
    const content = fs.readFileSync(FILE_PATH, "utf-8");
    const stats = fs.statSync(FILE_PATH);
    return NextResponse.json({ content, lastModified: stats.mtime });
  } catch {
    return NextResponse.json({ error: "Failed to read" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { content } = await req.json();
    fs.writeFileSync(FILE_PATH, content ?? "", "utf-8");
    const stats = fs.statSync(FILE_PATH);
    return NextResponse.json({ ok: true, lastModified: stats.mtime });
  } catch {
    return NextResponse.json({ error: "Failed to write" }, { status: 500 });
  }
}
