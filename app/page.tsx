"use client";

import { useMemo, useState } from "react";
import { parseEaf, formatTime, type EafResult } from "@/lib/eaf";
import { splitAudio } from "@/lib/wav";

const MAX_BYTES = 25 * 1024 * 1024;
const SPLIT_ABOVE = 3.5 * 1024 * 1024;
const AUDIO_EXTENSIONS = ["wav", "mp3", "m4a", "mp4", "mpeg", "mpga", "ogg", "webm", "flac"];

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState("auto");
  const [plainText, setPlainText] = useState("");
  const [eaf, setEaf] = useState<EafResult | null>(null);
  const [tier, setTier] = useState("all");
  const [showTimes, setShowTimes] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const output = useMemo(() => {
    if (eaf) {
      return eaf.entries
        .filter((entry) => tier === "all" || entry.tier === tier)
        .map((entry) => {
          const stamp = showTimes ? `[${formatTime(entry.start)}] ` : "";
          const tierName = showTimes && tier === "all" ? `(${entry.tier}) ` : "";
          return `${stamp}${tierName}${entry.text}`;
        })
        .join("\n");
    }
    return plainText;
  }, [eaf, tier, showTimes, plainText]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!file) {
      setError("Choose a file first.");
      return;
    }

    setLoading(true);
    setError("");
    setStatus("");
    setPlainText("");
    setEaf(null);
    setTier("all");
    setCopied(false);

    try {
      const extension = getExtension(file.name);

      if (extension === "eaf") {
        setStatus("Reading the ELAN file...");
        const xml = await file.text();
        const result = parseEaf(xml);
        if (result.entries.length === 0) {
          setError("This .eaf file has no annotation text in it.");
        } else {
          setEaf(result);
        }
        return;
      }

      if (!AUDIO_EXTENSIONS.includes(extension)) {
        setError("Unsupported file type. Use .wav, .eaf, .mp3, .m4a, .mp4, .webm, .ogg or .flac.");
        return;
      }

      let parts: File[] = [file];

      if (file.size > SPLIT_ABOVE) {
        setStatus("Preparing the recording. Long files take a little while...");
        try {
          parts = await splitAudio(file);
        } catch {
          setError("This file could not be decoded. Check that it is not damaged, or convert it to WAV or MP3.");
          return;
        }
      }

      const texts: string[] = [];

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];

        if (part.size > MAX_BYTES) {
          setError("This file is too large to upload. Convert it to MP3 or WAV and try again.");
          return;
        }

        setStatus(
          parts.length > 1
            ? `Transcribing part ${i + 1} of ${parts.length}. This can take a while...`
            : "Transcribing. This can take a moment..."
        );

        const form = new FormData();
        form.append("file", part);
        form.append("language", language);

        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (texts.length > 0) setPlainText(texts.join("\n\n"));
          const prefix = parts.length > 1 ? `Part ${i + 1} of ${parts.length} failed. ` : "";
          setError(prefix + (data.error ?? "Transcription failed."));
          return;
        }

        if (data.text) texts.push(String(data.text).trim());
      }

      if (texts.length === 0) {
        setError("No speech was found in this recording.");
      } else {
        setPlainText(texts.join("\n\n"));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
      setStatus("");
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Select the text and copy it manually.");
    }
  }

  function downloadText() {
    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const baseName = file ? file.name.replace(/\.[^.]+$/, "") : "transcript";
    link.href = url;
    link.download = `${baseName}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const hasResult = output !== "";

  return (
    <main className="page">
      <h1 className="title">Transcriber</h1>
      <p className="subtitle">
        Upload a recording and get every spoken word written out in letters. You can also open an ELAN .eaf
        file to read its annotations as text.
      </p>

      <form className="card" onSubmit={handleSubmit}>
        <div className="field">
          <label className="file-box">
            <input
              type="file"
              accept=".wav,.eaf,.mp3,.m4a,.mp4,.mpeg,.mpga,.ogg,.webm,.flac"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError("");
              }}
            />
            {file ? (
              <>
                <strong>{file.name}</strong>
                <small>{(file.size / (1024 * 1024)).toFixed(2)} MB. Click to choose a different file.</small>
              </>
            ) : (
              <>
                <strong>Choose a file</strong>
                <small>.wav and .eaf are supported, along with mp3, m4a, mp4, webm, ogg and flac</small>
              </>
            )}
          </label>
        </div>

        <div className="field">
          <label className="label" htmlFor="language">
            Spoken language (ignored for .eaf files)
          </label>
          <select
            id="language"
            className="select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="auto">Detect automatically</option>
            <option value="en">English</option>
            <option value="yo">Yoruba</option>
            <option value="ha">Hausa</option>
            <option value="sw">Swahili</option>
            <option value="fr">French</option>
            <option value="es">Spanish</option>
            <option value="ar">Arabic</option>
          </select>
          <p className="note">
            Setting the language gives better results than automatic detection. Less common languages may be
            transcribed less accurately.
          </p>
        </div>

        <button className="button" type="submit" disabled={loading}>
          {loading ? "Working..." : "Get the text"}
        </button>

        {status && <p className="status">{status}</p>}
        {error && <p className="error">{error}</p>}
      </form>

      {hasResult && (
        <section className="card">
          <div className="result-header">
            <h2 className="result-title">Text</h2>
            <div className="actions">
              <button className="button button-soft" type="button" onClick={copyText}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button className="button button-soft" type="button" onClick={downloadText}>
                Download .txt
              </button>
            </div>
          </div>

          {eaf && (
            <div className="options">
              <label>
                Tier:{" "}
                <select className="select" value={tier} onChange={(e) => setTier(e.target.value)}>
                  <option value="all">All tiers</option>
                  {eaf.tiers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input type="checkbox" checked={showTimes} onChange={(e) => setShowTimes(e.target.checked)} />{" "}
                Show time stamps
              </label>
            </div>
          )}

          <textarea className="output" value={output} readOnly />
        </section>
      )}
    </main>
  );
}