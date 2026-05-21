import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { password } = await req.json();
  const correct = process.env.REVIEWER_PASSWORD || "reviewer123";

  if (password === correct) {
    const res = NextResponse.json({ ok: true });
    res.cookies.set("reviewer_auth", correct, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });
    return res;
  }

  return NextResponse.json({ error: "Wrong password" }, { status: 401 });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("reviewer_auth");
  return res;
}
