# MediaVault

A fast, local-first Windows media library for organizing images, videos, and files — paired with the **MediaVault Web Clipper** Chrome extension.

## Highlights (v2.3.0)
- **Local-first storage:** All media and metadata stay on your PC (`Documents\MediaVault`).
- **Fast native streaming:** Custom `mediavault://` protocol with HTTP Range streaming for instant previews and video playback (no Base64 IPC overhead, `webSecurity: true`).
- **Organization tools:** Nested folders, cross-folder collections, color labels, tags, Inbox workflow, saved searches, structured search operators (`tag:`, `type:`, `color:`, `size:`, `created:`, `note:`, `source:`), duplicate detection (SHA-256), batch rename, and `Ctrl+Z` delete undo.
- **Responsive UI & Virtual Scrolling:** Smooth scrolling for large libraries with responsive layouts and collapsible drawers on narrow windows.
- **Bilingual UI:** English by default, switchable to Turkish anytime from **Settings → Appearance → Language**.
- **Web Clipper Extension (`web-clipper/`):** Drag-and-drop or right-click web images directly into MediaVault folders using an isolated Shadow DOM overlay.

## Development
```bash
npm install
npm run dev
```

## Build Windows Installers
```bash
npm run dist          # Builds both Setup and Portable .exe in release/
npm run dist:win      # NSIS Setup installer only
npm run dist:portable # Portable executable only
```

## License
See [LICENSE](./LICENSE).
