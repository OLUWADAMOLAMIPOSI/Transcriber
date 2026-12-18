import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "The API key is missing. Add GROQ_API_KEY to .env.local and restart the server." },
        { status: 500 }
      );
    }

    const incoming = await request.formData();
    const file = incoming.get("file");
    const language = incoming.get("language");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file was received." }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "The file is larger than 25 MB. Upload a shorter recording." },
        { status: 400 }
      );
    }

    const body = new FormData();
    body.append("file", file, file.name);
    body.append("model", "whisper-large-v3");
    body.append("response_format", "json");
    body.append("temperature", "0");

    if (typeof language === "string" && language !== "" && language !== "auto") {
      body.append("language", language);
    }

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body,
    });

    const raw = await response.text();
    let data: { text?: string; error?: { message?: string } } = {};
    try {
      data = JSON.parse(raw);
    } catch {
      data = {};
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error?.message ?? "Transcription failed. Please try again." },
        { status: response.status }
      );
    }

    return NextResponse.json({ text: data.text ?? "" });
  } catch {
    return NextResponse.json(
      { error: "Something went wrong while processing the file." },
      { status: 500 }
    );
  }
}
