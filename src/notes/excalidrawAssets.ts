// Excalidraw looks for its fonts here (copied in by scripts/copy-drawing-fonts.mjs), so drawings work
// offline and the desktop app never reaches out for them. It must be set before Excalidraw loads; the
// bundler runs a chunk's imports first, so it's set when the app starts (see main.tsx).
;(window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = '/excalidraw/'
