# Embed Excalidraw instead of building a custom canvas engine

To accelerate development on a side project, we embed `@excalidraw/excalidraw` in a Vite + React + TypeScript SPA rather than building a custom `<canvas>` or SVG rendering engine from scratch. Excalidraw provides freeform **Strokes**, **Shapes** with text labels, and customizable **Connectors** with shape binding out of the box, letting us focus on real-time collaboration and persistence.

## Considered Options

- **Custom HTML5 `<canvas>` / Konva / SVG engine**: Full control and learning value, but high upfront investment before reaching basic drawing, hit-testing, and bound-arrow routing.
- **Next.js**: Unnecessary SSR complexity for a client-only canvas component.

## Consequences

- Frontend is locked to React (client-side SPA).
- Image uploads are disabled/deferred in v1 so we do not need object/blob storage.
- We maintain a small custom Yjs ↔ Excalidraw binding (~100–150 lines) rather than depending on third-party wrappers like `y-excalidraw`.
