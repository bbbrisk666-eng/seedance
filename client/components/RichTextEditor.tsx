import React, { useCallback, useRef, useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { X, FileImage, FileVideo, FileAudio, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

// Expose methods to parent component
export interface RichTextEditorHandle {
  insertFiles: (files: File[]) => void;
}

// Check if running in Tauri
const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;

// Helper to get mime type from filename
function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeTypes: Record<string, string> = {
    // Images
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'bmp': 'image/bmp',
    'svg': 'image/svg+xml',
    // Videos
    'mp4': 'video/mp4',
    'mov': 'video/quicktime',
    'avi': 'video/x-msvideo',
    'mkv': 'video/x-matroska',
    'webm': 'video/webm',
    // Audio
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'ogg': 'audio/ogg',
    'm4a': 'audio/mp4',
    'flac': 'audio/flac',
    'aac': 'audio/aac',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

export interface MediaItem {
  id: string;
  url: string;
  type: 'image' | 'video' | 'audio';
  name?: string;
  index?: number; // Sequential index per type (e.g., image1, image2)
  file?: File; // Original File object for dataUrl conversion
}

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  mediaItems: MediaItem[];
  onMediaAdd: (items: MediaItem[]) => void;
  onMediaRemove: (id: string) => void;
  placeholder?: string;
  className?: string;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  isDraggingOver?: boolean;
}

// Inner component using forwardRef pattern
const RichTextEditorInner = React.forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  (
    {
      value,
      onChange,
      mediaItems,
      onMediaAdd,
      onMediaRemove,
      placeholder = "描述你想要生成的画面内容...",
      className,
      onDragOver,
      onDragLeave,
      onDrop,
      isDraggingOver,
    }: RichTextEditorProps,
    ref: React.ForwardedRef<RichTextEditorHandle>
  ) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [initialized, setInitialized] = useState(false);
  const mediaCounterRef = useRef({ image: 0, video: 0, audio: 0 });

  // Get type label with index
  const getTypeLabel = (type: 'image' | 'video' | 'audio', index: number): string => {
    switch (type) {
      case 'image': return `[图片${index}]`;
      case 'video': return `[视频${index}]`;
      case 'audio': return `[音频${index}]`;
    }
  };

  // Initialize editor content
  useEffect(() => {
    if (editorRef.current && !initialized) {
      editorRef.current.innerHTML = value;
      setInitialized(true);
    }
  }, [value, initialized]);

  // Sync text changes - preserve media markers in text
  const handleInput = useCallback(() => {
    if (editorRef.current) {
      // Get innerHTML and extract text with media markers
      const html = editorRef.current.innerHTML;

      // Replace media spans with their markers
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = html;

      // Process media spans
      tempDiv.querySelectorAll('span[data-media-id]').forEach(span => {
        const type = span.getAttribute('data-media-type') as 'image' | 'video' | 'audio';
        const index = span.getAttribute('data-media-index');
        if (type && index) {
          const marker = getTypeLabel(type, parseInt(index));
          // Create text node with marker (don't include any innerHTML like ×)
          const textNode = document.createTextNode(marker + ' ');
          span.replaceWith(textNode);
        }
      });

      // Now extract text - the markers are plain text nodes
      const text = (tempDiv.textContent || '').replace(/\s+/g, ' ').trim();
      onChange(text);
    }
  }, [onChange]);

  // Insert media at cursor position (or end of content)
  const insertMediaAtCursor = useCallback((items: MediaItem[]) => {
    if (!editorRef.current) {
      console.log('[RTE] insertMediaAtCursor: no editor ref');
      return;
    }

    // Deduplicate by file name + type (not by ID, since processFiles generates a new random ID each call)
    const existingFileKeys = new Set(
      Array.from(editorRef.current.querySelectorAll('span[data-file-name]'))
        .map(s => `${s.getAttribute('data-media-type')}::${s.getAttribute('data-file-name')}`)
    );
    const newItems = items.filter(item => {
      if (!item.name) return true; // items without name (e.g. from Tauri) always insert
      const key = `${item.type}::${item.name}`;
      return !existingFileKeys.has(key);
    });
    if (newItems.length === 0) {
      console.log('[RTE] insertMediaAtCursor: all items already inserted (dedup by name+type), skipping');
      return;
    }
    if (newItems.length < items.length) {
      console.log('[RTE] insertMediaAtCursor: filtered out', items.length - newItems.length, 'duplicate items by name+type');
    }

    // Ensure editor has focus first
    editorRef.current.focus();

    // Assign indices to items
    const itemsWithIndex = newItems.map(item => {
      mediaCounterRef.current[item.type]++;
      return {
        ...item,
        index: mediaCounterRef.current[item.type],
      };
    });

    // Try to get selection/cursor position
    const selection = window.getSelection();
    let inserted = false;

    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);

      // Check if cursor is in the editor
      if (editorRef.current.contains(range.commonAncestorContainer)) {
        itemsWithIndex.forEach((item) => {
          const span = createMediaElement(item);
          if (range.collapsed) {
            // Insert at cursor position within text node
            if (range.startContainer.nodeType === Node.TEXT_NODE) {
              const textNode = range.startContainer;
              const text = textNode.textContent || '';
              const pos = range.startOffset;

              const beforeText = document.createTextNode(text.substring(0, pos));
              const afterText = document.createTextNode(text.substring(pos));

              const parent = textNode.parentNode;
              if (parent) {
                parent.insertBefore(beforeText, textNode);
                parent.insertBefore(span, textNode);
                parent.insertBefore(afterText, textNode);
                parent.removeChild(textNode);
              }
            } else {
              // Cursor is in an element node (e.g., empty div), insert directly
              range.insertNode(span);
            }
            // Move cursor after the inserted span
            range.collapse(false);
          } else {
            // There's a selection - replace selection with span
            range.deleteContents();
            range.insertNode(span);
            range.collapse(false);
          }
        });
        inserted = true;
      }
    }

    // Fallback: insert at end of editor content
    if (!inserted) {
      // Create a range at the end of editor content
      const editorRange = document.createRange();
      const lastChild = editorRef.current.lastChild;

      if (lastChild) {
        // Insert after last child
        editorRange.setStartAfter(lastChild);
        editorRange.collapse(true);
      } else {
        // Editor is empty, insert at start
        editorRange.selectNodeContents(editorRef.current);
        editorRange.collapse(true);
      }

      // Also ensure proper cursor position for next insert
      selection?.removeAllRanges();
      selection?.addRange(editorRange);

      itemsWithIndex.forEach((item) => {
        const span = createMediaElement(item);
        editorRange.insertNode(span);
        // Move range after inserted span for next item
        editorRange.setStartAfter(span);
        editorRange.collapse(true);
      });
      inserted = true;
    }

    onMediaAdd(itemsWithIndex);
    console.log('[RTE] Spans inserted, calling onMediaAdd. Editor content:', editorRef.current?.innerHTML?.substring(0, 200));
    // NOTE: Don't call handleInput() here - it triggers onChange which updates
    // parent state, causing useEffect to overwrite the just-inserted spans.
    // The spans stay in the DOM and handleInput fires naturally on user input.
  }, [onMediaAdd]);

  // Create a DOM element for media with label
  const createMediaElement = (item: MediaItem): HTMLSpanElement => {
    const span = document.createElement('span');
    span.contentEditable = 'false';
    span.setAttribute('data-media-id', item.id);
    span.setAttribute('data-media-type', item.type);
    span.setAttribute('data-media-index', String(item.index || 1));
    if (item.name) {
      span.setAttribute('data-file-name', item.name);
    }

    const label = getTypeLabel(item.type, item.index || 1);

    // Style based on type
    const typeStyles = {
      image: 'bg-blue-500/20 border-blue-500/40 text-blue-300',
      video: 'bg-purple-500/20 border-purple-500/40 text-purple-300',
      audio: 'bg-green-500/20 border-green-500/40 text-green-300',
    };

    const typeIcons = {
      image: FileImage,
      video: FileVideo,
      audio: FileAudio,
    };

    span.className = cn(
      "inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded border text-xs font-medium",
      typeStyles[item.type]
    );
    span.style.display = 'inline-flex';
    span.style.verticalAlign = 'middle';

    // Create icon
    const IconComponent = typeIcons[item.type];
    const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    iconSvg.setAttribute('class', 'w-3 h-3');
    iconSvg.setAttribute('fill', 'none');
    iconSvg.setAttribute('stroke', 'currentColor');
    iconSvg.setAttribute('viewBox', '0 0 24 24');

    const paths = {
      image: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z',
      video: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
      audio: 'M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3',
    };

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('d', paths[item.type]);
    iconSvg.appendChild(path);

    span.appendChild(iconSvg);

    // Label text
    const labelText = document.createTextNode(label);
    span.appendChild(labelText);

    // Remove button - use SVG instead of text to avoid × appearing in innerText
    const removeBtn = document.createElement('button');
    removeBtn.setAttribute('aria-hidden', 'true');
    removeBtn.className = 'ml-1 w-4 h-4 flex items-center justify-center hover:bg-red-500/50 rounded transition-colors text-white/70 hover:text-white';
    removeBtn.style.cssText = 'background:none;border:none;cursor:pointer;padding:0;overflow:hidden;line-height:0';
    removeBtn.innerHTML = '<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    removeBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      span.remove();
      onMediaRemove(item.id);
      handleInput();
    };
    span.appendChild(removeBtn);

    return span;
  };

  // Handle drag over for the editor
  const handleEditorDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDragOver?.(e);
  };

  const handleEditorDrop = (e: React.DragEvent) => {
    console.log('[RTE] handleEditorDrop fired', {
      hasFiles: !!(e.dataTransfer?.files?.length),
      fileCount: e.dataTransfer?.files?.length || 0,
      targetTag: (e.target as HTMLElement)?.tagName,
      targetContentEditable: (e.target as HTMLElement)?.contentEditable,
      currentTarget: e.currentTarget?.tagName,
      dataTransferTypes: e.dataTransfer?.types,
      dataTransferItems: e.dataTransfer?.items?.length || 0,
    });
    e.preventDefault();
    e.stopPropagation();
    // Don't call onDrop?.(e) here - it would cause double insertion.
    // onDrop (handleGlobalDrop) calls insertFiles which also calls insertMediaAtCursor.
    // We handle the drop entirely within the editor via processFiles.
    // The parent is notified via onMediaAdd callback from insertMediaAtCursor.

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      const fileArray = Array.from(files);
      console.log('[RTE] Files in drop event:', fileArray.map(f => ({ name: f.name, type: f.type, size: f.size })));
      console.log('[RTE] Calling processFiles with', fileArray.length, 'files');
      processFiles(fileArray);
    } else {
      // Check if files might be in items
      const items = e.dataTransfer?.items;
      if (items && items.length > 0) {
        console.log('[RTE] No files directly, checking items:', Array.from(items).map(i => ({ kind: i.kind, type: i.type })));
        // Try to get files from items
        const fileList: File[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) fileList.push(file);
          }
        }
        if (fileList.length > 0) {
          console.log('[RTE] Got files from items:', fileList.map(f => f.name));
          processFiles(fileList);
        } else {
          console.log('[RTE] No files found in drop event at all');
        }
      } else {
        console.log('[RTE] No files in dataTransfer');
      }
    }
  };

  // Process files and add to editor
  const processFiles = useCallback((files: File[]) => {
    const newMediaItems: MediaItem[] = files.map((file: File) => {
      const type = file.type.startsWith('image/') ? 'image'
        : file.type.startsWith('video/') ? 'video'
        : file.type.startsWith('audio/') ? 'audio'
        : 'image';
      return {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        url: URL.createObjectURL(file),
        type,
        name: file.name,
        file, // Pass the File object for dataUrl conversion
      };
    });

    insertMediaAtCursor(newMediaItems);
  }, [insertMediaAtCursor]);

  // Expose insertFiles method to parent (must be after processFiles definition)
  useImperativeHandle(ref, () => ({
    insertFiles: (files: File[]) => {
      if (files.length > 0) {
        processFiles(files);
      }
    }
  }), [processFiles]);

  // Handle paste with files
  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }

    if (files.length > 0) {
      e.preventDefault();
      processFiles(files);
    }
  }, []);

  // Handle Tauri native file drop events
  useEffect(() => {
    if (!isTauri) return;

    let unlistenDrop: (() => void) | undefined;
    let unlistenEnter: (() => void) | undefined;
    let unlistenLeave: (() => void) | undefined;
    let unlistenOver: (() => void) | undefined;

    const setupListeners = async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event');

        unlistenEnter = await listen('tauri://drag-enter', () => {
          onDragOver?.({ preventDefault: () => {} } as React.DragEvent);
        });

        unlistenLeave = await listen('tauri://drag-leave', () => {
          onDragLeave?.({} as React.DragEvent);
        });

        unlistenOver = await listen('tauri://drag-over', () => {
          onDragOver?.({ preventDefault: () => {} } as React.DragEvent);
        });

        unlistenDrop = await listen<{ paths: string[]; position: { x: number; y: number } }>('tauri://drag-drop', async (event) => {
          console.log('[RTE-Tauri] drag-drop event received', event.payload);
          onDragLeave?.({} as React.DragEvent);

          const paths = event.payload.paths;
          console.log('[RTE-Tauri] paths:', paths);
          if (paths && paths.length > 0) {
            const { readFile } = await import('@tauri-apps/plugin-fs');
            const newMediaItems: MediaItem[] = [];

            for (const path of paths) {
              try {
                console.log('[RTE-Tauri] Reading file:', path);
                const contents = await readFile(path);
                const fileName = path.split('/').pop() || path.split('\\').pop() || 'file';
                const mimeType = getMimeType(fileName);
                const blob = new Blob([contents], { type: mimeType });
                const file = new File([blob], fileName, { type: mimeType });

                const type = file.type.startsWith('image/') ? 'image'
                  : file.type.startsWith('video/') ? 'video'
                  : file.type.startsWith('audio/') ? 'audio'
                  : 'image';

                console.log('[RTE-Tauri] File processed:', { fileName, type, size: file.size });
                newMediaItems.push({
                  id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                  url: URL.createObjectURL(file),
                  type,
                  name: fileName,
                });
              } catch (e) {
                console.error('[RTE-Tauri] Failed to read file:', path, e);
              }
            }

            console.log('[RTE-Tauri] Calling insertMediaAtCursor with', newMediaItems.length, 'items');
            if (newMediaItems.length > 0) {
              insertMediaAtCursor(newMediaItems);
            }
          } else {
            console.log('[RTE-Tauri] No paths in event payload');
          }
        });
      } catch (e) {
        console.error('Failed to setup Tauri file drop listeners:', e);
      }
    };

    setupListeners();

    return () => {
      unlistenDrop?.();
      unlistenEnter?.();
      unlistenLeave?.();
      unlistenOver?.();
    };
  }, [isTauri, onDragOver, onDragLeave, insertMediaAtCursor]);

  // Get media count for display
  const imageCount = mediaItems.filter(m => m.type === 'image').length;
  const videoCount = mediaItems.filter(m => m.type === 'video').length;
  const audioCount = mediaItems.filter(m => m.type === 'audio').length;

  return (
    <div className={className}>
      {/* Media count badges */}
      {(imageCount > 0 || videoCount > 0 || audioCount > 0) && (
        <div className="flex gap-1 mb-2">
          {imageCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
              <FileImage className="w-3 h-3 inline mr-0.5" />
              {imageCount}/9
            </span>
          )}
          {videoCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">
              <FileVideo className="w-3 h-3 inline mr-0.5" />
              {videoCount}/3
            </span>
          )}
          {audioCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 border border-green-500/30">
              <FileAudio className="w-3 h-3 inline mr-0.5" />
              {audioCount}/3
            </span>
          )}
        </div>
      )}

      {/* Editor container */}
      <div
        data-editor-container
        className={cn(
          "relative rounded-lg border transition-all",
          isDraggingOver
            ? "border-blue-500 bg-blue-500/10"
            : "border-white/10 bg-white/5 hover:border-white/20"
        )}
        onDragOver={handleEditorDragOver}
        onDragLeave={onDragLeave}
        onDrop={handleEditorDrop}
      >
        {/* Placeholder */}
        {!value && mediaItems.length === 0 && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-white/20 pointer-events-none">
            {placeholder}
          </div>
        )}

        {/* Drop overlay */}
        {isDraggingOver && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-blue-500/20 rounded-lg">
            <div className="flex items-center gap-2 text-blue-400">
              <Plus className="w-5 h-5" />
              <span className="text-sm">释放以添加文件</span>
            </div>
          </div>
        )}

        {/* Contenteditable editor */}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={handleInput}
          onPaste={handlePaste}
          className={cn(
            "min-h-[48px] max-h-[120px] overflow-y-auto p-3 text-sm text-white outline-none whitespace-pre-wrap break-words"
          )}
          style={{ whiteSpace: 'pre-wrap' }}
        />

        {/* Hidden textarea for form submission */}
        <textarea
          className="hidden"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}
);
// Re-export types
export type { RichTextEditorHandle, MediaItem };
// Alias for backward compatibility
export { RichTextEditorInner as RichTextEditor };


