import * as Y from "yjs";

export interface SyncableElement {
  id: string;
  version: number;
  versionNonce: number;
  index?: string | null;
  isDeleted?: boolean;
  [key: string]: unknown;
}

export function shouldWriteElement(
  existing: SyncableElement | undefined,
  incoming: SyncableElement
): boolean {
  if (!existing) {
    return true;
  }

  if (incoming.version !== existing.version) {
    return incoming.version > existing.version;
  }

  if (incoming.versionNonce === existing.versionNonce) {
    return false;
  }

  return incoming.versionNonce < existing.versionNonce;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function sortElements<T extends SyncableElement>(
  elements: readonly T[]
): T[] {
  return [...elements].sort((a, b) => {
    const aIndex = a.index ?? null;
    const bIndex = b.index ?? null;

    if (aIndex !== null && bIndex !== null && aIndex !== bIndex) {
      return compareStrings(aIndex, bIndex);
    }
    if (aIndex !== null && bIndex === null) {
      return -1;
    }
    if (aIndex === null && bIndex !== null) {
      return 1;
    }

    return compareStrings(a.id, b.id);
  });
}

export const ELEMENTS_MAP_NAME = "elements";

export interface ExcalidrawYjsAdapterOptions<T extends SyncableElement> {
  doc: Y.Doc;
  onRemoteChange: (elements: T[]) => void;
}

export interface ExcalidrawYjsAdapter<T extends SyncableElement> {
  getElements: () => T[];
  pushLocalElements: (elements: readonly T[]) => void;
  destroy: () => void;
}

export function createExcalidrawYjsAdapter<T extends SyncableElement>(
  options: ExcalidrawYjsAdapterOptions<T>
): ExcalidrawYjsAdapter<T> {
  const { doc, onRemoteChange } = options;
  const yElements = doc.getMap<T>(ELEMENTS_MAP_NAME);
  const localOrigin = Symbol("excalidraw-local");

  const getElements = (): T[] => {
    // Clone on read so Excalidraw's in-place mutations never alter the snapshot
    // stored inside Y.Map (otherwise shouldWriteElement sees matching versions
    // and drops subsequent edits on remote elements).
    return sortElements(
      Array.from(yElements.values(), el => structuredClone(el))
    );
  };

  const pushLocalElements = (elements: readonly T[]): void => {
    const changed: T[] = [];

    for (const element of elements) {
      const existing = yElements.get(element.id);
      if (shouldWriteElement(existing, element)) {
        changed.push(element);
      }
    }

    if (changed.length === 0) {
      return;
    }

    doc.transact(() => {
      for (const element of changed) {
        // Clone on write so Y.Map keeps an immutable snapshot; Excalidraw
        // mutates element objects in-place during drags/resizes, which would
        // otherwise overwrite existing.version and cause shouldWriteElement to
        // skip follow-up frames (leaving remote Participants with a 0x0 dot).
        yElements.set(element.id, structuredClone(element));
      }
    }, localOrigin);
  };

  const handleYMapChange = (event: Y.YMapEvent<T>): void => {
    if (event.transaction.origin === localOrigin) {
      return;
    }
    onRemoteChange(getElements());
  };

  const destroy = () => {
    yElements.unobserve(handleYMapChange);
  };

  yElements.observe(handleYMapChange);

  return {
    getElements,
    pushLocalElements,
    destroy,
  };
}
