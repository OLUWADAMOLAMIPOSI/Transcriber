# Transcriber

Upload a recording and get the spoken words written out as normal text.
Also opens ELAN .eaf files and shows their annotations as text.

## Run it

1. Install Node.js 18 or newer.
2. In this folder run: `npm install`
3. Get a free key at console.groq.com (API Keys), then copy `.env.example` to `.env.local`
   and put the key in it:
   `GROQ_API_KEY=your_key_here`
4. Run: `npm run dev`
5. Open http://localhost:3000

## Files it accepts

- .wav (long files are compressed in the browser first, up to about 13 minutes per upload)
- .eaf (read directly in the browser, no key needed)
- mp3, m4a, mp4, webm, ogg, flac

## Notes

- Choose the spoken language when you know it. It improves accuracy.
- Do not commit `.env.local`. It is already in `.gitignore`.
- Vercel limits request size to about 4.5 MB on its serverless functions, so for longer
  files host it on a platform without that limit, or run it locally.
