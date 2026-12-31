# PulseCraft Studio

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Framework](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8.x-646cff.svg)](https://vitejs.dev)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

**PulseCraft Studio** is a professional, high-performance web-native music visualizer and long-form video creation suite. Built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Web Audio API**, and **HTML5 Canvas 2D / MediaRecorder**, it turns any audio file into aesthetic, beat-synced videos formatted for social media and video streaming platforms.

Inspired by legendary software and music channels (Avee Player, Trap Nation, Monstercat, Phonk Drift), PulseCraft Studio features frame-accurate beat sync, running corner frame lights, custom text/watermark overlays, a **60M+ Long-Form Audio Clipper**, and instant local **Snapshot Configuration Profiles**.

---

## 🌟 Core Features

### 1. Audio-Reactive Visualizer Templates
- **11+ Visualizer Styles**:
  - `Avee Classic Dual-Wing`: Signature dual-winged spectrum ring with center badge and reactive kick bounce.
  - `Phonk Reaper Crown`: Aggressive double-contour glowing crown with spiky waveform and chromatic glitch.
  - `Trap Nation Monolith`: 360° circular radial spikes with explosive particle bursts on heavy sub-kicks.
  - `Cyber Horizon HUD`: Retro 80s synthwave perspective wireframe ceiling/floor HUD with CRT scanlines.
  - `Neon Box Frame`: Double neon picture frame with running corner glow lights and floating shapes.
  - `Tunnel Portal`: 3D infinite lightspeed tunnel with warping depth and dynamic camera zoom.
  - `Twin Woofers`: Dual subwoofers with pulsing speaker cones and dual wave visualizer arcs.
  - `Monstercat Bars`: Horizontal spectrum analyzer with logarithmic frequency scaling.
- **Running Corner Frame Lights**: Glowing edge beam traveling continuously around the screen border with sub-bass kick reaction and sci-fi corner brackets.
- **Social Media Aspect Ratios**:
  - **9:16 Vertical**: TikTok, Instagram Reels, YouTube Shorts.
  - **16:9 Landscape**: YouTube, Twitter/X, desktop displays.
  - **1:1 Square**: Instagram Feed.
  - **4:5 Portrait**: Social media vertical feeds.

### 2. Snapshot Configuration Profiles (New)
- **Local Storage Vault**: Save your complete setup (colors, templates, edge light, overlays, and beat sensitivity) to `localStorage` with a custom name and description.
- **Instant Recall**: 1-click switching between different saved setups without reconfiguring sliders.
- **Factory Curated Presets**: Pre-seeded with *Dialekt Melodic Sunset*, *Phonk Reaper 808*, *Cyber Horizon HUD*, and *Midnight Trap Monolith*.
- **JSON Import & Export**: Export any profile to `.json` for backup or sharing across devices, and import JSON profiles instantly.

### 3. Global Keyboard Shortcuts (New)
Navigate and control playback hands-free from anywhere in the app:
- **`Spacebar`**: Toggle Play / Pause.
- **`◄ Left Arrow`**: Seek backward by 5 seconds (`Shift + ◄` for 10 seconds).
- **`► Right Arrow`**: Seek forward by 5 seconds (`Shift + ►` for 10 seconds).
- **Smart Input Detection**: Automatically disabled when typing into text boxes, forms, or inputs.

### 4. Long-Form Audio Clipper (60M+ & 120M+)
- **Low-Memory Streaming**: Stream 1–2+ hour DJ sets, festival recordings, or podcast episodes without memory exhaustion.
- **Macro & Zoom Scrubber**: Dual-layer timeline providing macro bird's-eye view (0:00–60:00+) and zoom view (`1x`, `5x`, `15x`, `30x`) with sub-second accuracy.
- **Embedded Mini-Visualizer**: Test clip reactivity in real time before committing to a full render.
- **Sequential Batch Queue**: Queue multiple marked clips from one audio set and export them sequentially in one go.
- **Automatic Beat Drop Detection**: Web Audio `AnalyserNode` automatically detects energy spikes and marks drop timestamps.

### 5. Fully Responsive Mobile & Desktop Design
- **Desktop (Technical 3-Column Layout)**: 80px left rail, 340px modular sidebar inspector, and full-resolution viewport stage.
- **Mobile & Tablet**: Slide-over drawer sheet toggled via header `☰ FX` or bottom navigation, touch-friendly scrubbers, and horizontally scrollable template cards.
- **Low-Load Defaults**: Pre-configured at 480p preview resolution and 30 FPS cap to ensure smooth playback on lower-spec laptops and mobile devices without browser hanging.

---

## ⌨️ Keyboard Shortcuts Reference

| Shortcut | Action | Scope |
|---|---|---|
| `Space` | Toggle Play / Pause | Global (outside text inputs) |
| `◄ Left Arrow` | Rewind 5 seconds | Global |
| `Shift + ◄` | Rewind 10 seconds | Global |
| `► Right Arrow` | Fast Forward 5 seconds | Global |
| `Shift + ►` | Fast Forward 10 seconds | Global |

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Framework** | [React 19](https://react.dev), [TypeScript 5](https://www.typescriptlang.org) |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com), [Lucide React Icons](https://lucide.dev) |
| **Audio Processing** | Web Audio API (`AudioContext`, `AnalyserNode`, `MediaElementAudioSourceNode`, procedural oscillators) |
| **Rendering** | HTML5 Canvas 2D, harmonic damping spring physics, custom glow shaders |
| **Export Engine** | `MediaRecorder` (`video/webm; codecs=vp9,opus` / `h264`), Canvas `captureStream` |
| **Build & Dev Tooling** | [Vite 8](https://vitejs.dev), PostCSS, ESBuild |
| **Deployment** | [Vercel](https://vercel.com), Netlify, Docker, Cloud Run |

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.0.0 or higher (v20+ LTS recommended)
- **Package Manager**: `npm`, `pnpm`, or `bun`

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/pulsecraft-studio.git
cd pulsecraft-studio
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Start Local Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Build for Production
```bash
npm run build
```
The optimized production bundle will be generated in `/dist`.

---

## ☁️ Deploying to Vercel (Zero-Config)

PulseCraft Studio is pre-configured for zero-friction Vercel deployment:

1. Push your repository to **GitHub**:
   ```bash
   git add .
   git commit -m "feat: complete PulseCraft Studio setup"
   git push origin main
   ```
2. Log into [vercel.com](https://vercel.com) and click **"Add New..."** > **"Project"**.
3. Select your GitHub repository.
4. Vercel automatically detects the **Vite** preset:
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
5. The included `vercel.json` provides:
   - Single-Page Application (SPA) URL rewrites (`/(.*)` -> `/index.html`) so refreshing or direct navigation never yields 404 errors.
   - Modern security headers (`X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`).
   - Long-term immutable caching for static assets.
6. Click **Deploy**. Your app will be live globally within seconds!

For advanced database architecture (Supabase PostgreSQL, Auth, and Cloud Storage for users), see [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## 👥 Community Guidelines & Contributing

We welcome contributions from the community! Please read our:
- [Contributing Guidelines](./CONTRIBUTING.md) for pull request instructions and coding standards.
- [Code of Conduct](./CODE_OF_CONDUCT.md) to keep our community welcoming and harassment-free.

---

## 📄 License

This project is licensed under the **Apache-2.0 License**. See the [LICENSE](./LICENSE) file for details.

### Optional full-stage beat ripples

In **Visuals**, switch on **Long-range beat waves**. Each distinct kick spawns a soft
ripple that travels outward from the visualizer even if the center badge is off.
Use Reach (1x = farthest canvas corner), Travel time and Wave strength to adjust
the flow. The option is off by default for existing projects and presets. Preview
and offline export share the same renderer; no audio settings are changed.

Focused regression tests (visual-only synthetic analysis, no music required):
```sh
node --import tsx --test tests/*.test.mjs
```
