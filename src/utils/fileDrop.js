/**
 * Extract the first dropped file from a DragEvent's DataTransfer object.
 * Falls back to DataTransferItemList when `files` is empty.
 */
export function extractDroppedFile(dataTransfer) {
  if (!dataTransfer) return null;
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return dataTransfer.files[0];
  }
  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i += 1) {
      const item = dataTransfer.items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }
  return null;
}

/**
 * Create React drag-and-drop event handlers for a file dropzone.
 */
export function createFileDropHandlers({ onFileDrop, onDragChange, disabled = false }) {
  const isFileDrag = (e) => {
    const types = e.dataTransfer?.types;
    if (!types || types.length === 0) return true;
    return Array.from(types).includes('Files');
  };

  return {
    onDragEnter: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled || !isFileDrag(e)) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      onDragChange?.(true);
    },
    onDragOver: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) {
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
        return;
      }
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      onDragChange?.(true);
    },
    onDragLeave: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) {
        return;
      }
      onDragChange?.(false);
    },
    onDrop: (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDragChange?.(false);
      if (disabled) return;
      const file = extractDroppedFile(e.dataTransfer);
      if (file) {
        onFileDrop?.(file);
      }
    }
  };
}
