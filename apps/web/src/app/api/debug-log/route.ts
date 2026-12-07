import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    console.log(`[TERMINAL-LOG] ${new Date().toISOString()}`, JSON.stringify(body));
  } catch {
    // ignore malformed log
  }
  return NextResponse.json({ ok: true });
}