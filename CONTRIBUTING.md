# Contributing to PulseCraft Studio

Thank you for your interest in contributing to **PulseCraft Studio**! We welcome community contributions to expand audio-reactive templates, performance improvements, visualizer shaders, and format support.

---

## 📜 Code of Conduct

Please review and adhere to our [Code of Conduct](./CODE_OF_CONDUCT.md). By participating in this project, you agree to maintain a respectful, welcoming, and harassment-free community.

---

## 🛠️ Development Setup

1. **Fork and clone the repository**:
   ```bash
   git clone https://github.com/your-username/pulsecraft-studio.git
   cd pulsecraft-studio
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the local Vite dev server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` to preview changes in real time.

4. **Verify types and build**:
   ```bash
   npm run lint
   npm run build
   ```

---

## 📐 Coding Standards & Guidelines

- **TypeScript Strictness**: Keep types clean, explicit, and avoid using `any` whenever possible.
- **Tailwind CSS v4**: Use utility classes for responsive design (`sm:`, `md:`, `lg:`) and maintain dark-mode high-contrast Technical styling (`#0b0c0d` background, `#ff3e00` safety orange accent).
- **Client-Side Audio Safety**: Always use `HTMLAudioElement` object streaming or AudioContext nodes; do not buffer entire uncompressed WAVs in memory for multi-hour files.
- **Browser Performance**:
  - Keep canvas animation loops strictly inside `requestAnimationFrame`.
  - Cap particle counts and complex blur filters according to preview resolution settings (`DEFAULT_CONFIG.preview`).
  - Do not trigger heavy React state updates on every animation frame.

---

## 🔀 Submitting a Pull Request

1. Create a feature branch from `main`:
   ```bash
   git checkout -b feature/new-visualizer-template
   ```
2. Commit changes with clear, descriptive commit messages:
   ```bash
   git commit -m "feat(templates): add dynamic neon waveform shader"
   ```
3. Push your branch to GitHub:
   ```bash
   git push origin feature/new-visualizer-template
   ```
4. Open a **Pull Request** targeting `main` with:
   - Summary of changes and screenshots/GIFs demonstrating visual adjustments.
   - Confirmation that `npm run lint` and `npm run build` pass without errors.
   - Testing steps across both Desktop and Mobile viewports.

---

## 🐛 Reporting Issues

If you find a bug or have a feature suggestion, please open a GitHub Issue with:
- Browser and OS version (e.g., Chrome 124 on macOS).
- Steps to reproduce the issue.
- Expected behavior vs. observed behavior.
- Relevant console logs or screenshots.
