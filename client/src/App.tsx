/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  Plus,
  Video,
  Image as ImageIcon,
  Music,
  Clock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Settings2,
  Zap,
  Play,
  Upload,
  Volume2,
  VolumeX,
  ArrowUp,
  Loader2,
  X,
  RefreshCw,
  FileVideo,
  FileImage,
  FileAudio,
  Copy,
  Check,
  FolderOpen,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { SettingsPanel } from '@/components/SettingsPanel';
import { VideoPreview } from '@/components/VideoPreview';
import { HistoryList } from '@/components/HistoryList';
import { RichTextEditor, RichTextEditorHandle, MediaItem } from '@/components/RichTextEditor';
import { useGenerate, useTasks, useTask } from '@/src/hooks/useApi';
import api, { type TaskResponse } from '@/src/lib/api';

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

// --- Types ---

type GenerationMode = 'text-to-video' | 'all-around' | 'image-to-video' | 'first-last-frame';

interface GenerationSettings {
  aspectRatio: string;
  resolution: string;
  durationMode: 'seconds' | 'smart';
  duration: number;
  count: number;
  outputAudio: boolean;
  model: 'seedance2.0' | 'seedance 2.0 fast';
}

interface MediaFile {
  id: string;
  file: File;
  url: string; // Blob URL for UI display
  dataUrl?: string; // Base64 data URI for API calls
  type: 'image' | 'video' | 'audio';
  name?: string; // Original file name for reference
  index?: number; // Sequential index per type for marker mapping
}

// Convert a File to a base64 data URI
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Convert MediaFile to MediaItem for RichTextEditor
function toMediaItem(file: MediaFile): MediaItem {
  return {
    id: file.id,
    url: file.url,
    type: file.type,
    name: file.name,
    index: (file as any).index,
    file: file.file,
  };
}

// Convert MediaItem back to MediaFile
function toMediaFile(item: MediaItem): MediaFile {
  return {
    id: item.id,
    file: item.file || new File([], item.name || 'file'),
    url: item.url,
    type: item.type,
    name: item.name,
    index: item.index,
  };
}

// Build prompt with media markers replaced by actual URLs
function buildPromptWithMedia(prompt: string, mediaFiles: MediaFile[]): string {
  let result = prompt;

  // Group media files by type
  const images = mediaFiles.filter(f => f.type === 'image');
  const videos = mediaFiles.filter(f => f.type === 'video');
  const audios = mediaFiles.filter(f => f.type === 'audio');

  // Replace markers in text (ONLY replaces marker text, does NOT embed base64 data)
  // Images/videos/audios are sent via separate imageUrls/videoUrls/audioUrls fields,
  // so the prompt should only contain clean marker text for readability
  images.forEach((f, i) => {
    const marker = `[图片${i + 1}]`;
    if (result.includes(marker)) {
      result = result.replace(marker, `[图片${i + 1}]`);
    }
  });

  videos.forEach((f, i) => {
    const marker = `[视频${i + 1}]`;
    if (result.includes(marker)) {
      result = result.replace(marker, `[视频${i + 1}]`);
    }
  });

  audios.forEach((f, i) => {
    const marker = `[音频${i + 1}]`;
    if (result.includes(marker)) {
      result = result.replace(marker, `[音频${i + 1}]`);
    }
  });

  return result;
}

// --- Components ---

const AspectRatioOption = ({
  label,
  ratio,
  active,
  onClick
}: {
  key?: React.Key,
  label: string,
  ratio: string,
  active: boolean,
  onClick: () => void,
}) => {
  const [w, h] = ratio.split(':').map(Number);
  const isSmart = label === '智能';

  return (
    <div
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-2 cursor-pointer group",
        active ? "text-white" : "text-white/40 hover:text-white/60"
      )}
    >
      <div className={cn(
        "w-12 h-12 rounded-lg border flex items-center justify-center transition-all duration-200",
        active ? "bg-white/10 border-white/20" : "border-white/10 group-hover:border-white/20 bg-white/5"
      )}>
        {isSmart ? (
          <div className="relative w-6 h-6 border-2 border-dashed border-current rounded flex items-center justify-center">
            <div className="w-1 h-1 bg-current rounded-full" />
          </div>
        ) : (
          <div
            className="border-2 border-current rounded-sm"
            style={{
              width: w > h ? '24px' : (w === h ? '18px' : '14px'),
              height: h > w ? '24px' : (w === h ? '18px' : '14px')
            }}
          />
        )}
      </div>
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
};

// Upload zone component with file picker support
const UploadZone = ({
  label,
  accept,
  multiple = false,
  files,
  onFilesChange,
  className,
  icon: Icon = Upload,
}: {
  label: string;
  accept?: string;
  multiple?: boolean;
  files: MediaFile[];
  onFilesChange: (files: MediaFile[]) => void;
  className?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Handle file selection - works with both native input and Tauri dialog
  const handleFiles = useCallback(async (newFiles: File[]) => {
    const mediaFiles: MediaFile[] = newFiles.map((file: File) => {
      const type = file.type.startsWith('image/') ? 'image'
        : file.type.startsWith('video/') ? 'video'
        : file.type.startsWith('audio/') ? 'audio'
        : 'image';
      return {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        url: URL.createObjectURL(file),
        type,
        name: file.name,
      };
    });

    if (multiple) {
      onFilesChange([...files, ...mediaFiles]);
    } else {
      // Revoke old URLs
      files.forEach(f => URL.revokeObjectURL(f.url));
      onFilesChange(mediaFiles.slice(0, 1));
    }
  }, [files, multiple, onFilesChange]);

  // Open file picker - uses Tauri dialog if available, otherwise native input
  const handleClick = useCallback(async () => {
    if (isTauri) {
      try {
        // Dynamic import Tauri APIs
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          multiple,
          filters: accept ? [{
            name: 'Media Files',
            extensions: accept.split(',').map(ext => ext.trim().replace('image/*', 'png,jpg,jpeg,gif,webp,bmp').replace('video/*', 'mp4,mov,avi,mkv,webm').replace('audio/*', 'mp3,wav,ogg,m4a,flac'))
          }] : undefined
        });
        if (selected) {
          const paths = Array.isArray(selected) ? selected : [selected];
          // Convert file paths to File objects using fetch
          const fileObjects: File[] = [];
          for (const path of paths) {
            try {
              const { readFile } = await import('@tauri-apps/plugin-fs');
              const contents = await readFile(path);
              const fileName = path.split('/').pop() || 'file';
              const mimeType = getMimeType(fileName);
              const blob = new Blob([contents], { type: mimeType });
              fileObjects.push(new File([blob], fileName, { type: mimeType }));
            } catch (e) {
              console.error('Failed to read file:', path, e);
            }
          }
          if (fileObjects.length > 0) {
            handleFiles(fileObjects);
          }
        }
      } catch (e) {
        console.error('Tauri dialog error, falling back to input:', e);
        inputRef.current?.click();
      }
    } else {
      inputRef.current?.click();
    }
  }, [handleFiles, multiple, accept]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files as FileList);
    handleFiles(droppedFiles);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (id: string) => {
    const file = files.find(f => f.id === id);
    if (file) URL.revokeObjectURL(file.url);
    onFilesChange(files.filter(f => f.id !== id));
  };

  const getFileIcon = (type: string) => {
    switch (type) {
      case 'video': return FileVideo;
      case 'audio': return FileAudio;
      default: return FileImage;
    }
  };

  return (
    <div className={cn("relative", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleInputChange}
        className="hidden"
      />

      {files.length === 0 ? (
        <div
          onClick={handleClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "w-full h-full rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1 cursor-pointer transition-all",
            isDragging
              ? "border-blue-400 bg-blue-500/10"
              : "border-white/10 hover:border-white/20 hover:bg-white/5"
          )}
        >
          <Icon className="w-5 h-5 text-white/40" />
          <span className="text-[10px] text-white/40">{label}</span>
        </div>
      ) : (
        <div className="relative w-full h-full rounded-lg overflow-hidden bg-white/5 border border-white/10">
          {files.map(file => {
            const FileIcon = getFileIcon(file.type);
            return (
              <div key={file.id} className="relative w-full h-full min-h-0">
                {file.type === 'image' ? (
                  <img src={file.url} alt="" className="w-full h-full object-cover" />
                ) : file.type === 'video' ? (
                  <div className="w-full h-full flex items-center justify-center bg-purple-500/10">
                    <div className="flex flex-col items-center gap-1">
                      <FileVideo className="w-6 h-6 text-purple-400" />
                      <span className="text-[10px] text-purple-300 truncate max-w-[60px]">{file.name || '视频'}</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <FileIcon className="w-8 h-8 text-white/40" />
                  </div>
                )}
                <button
                  onClick={(e) => { e.stopPropagation(); removeFile(file.id); }}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center hover:bg-black/80 transition-colors"
                >
                  <X className="w-3 h-3 text-white" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [mode, setMode] = useState<GenerationMode>('all-around');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<GenerationSettings>({
    aspectRatio: '16:9',
    resolution: '720p',
    durationMode: 'seconds',
    duration: 5,
    count: 1,
    outputAudio: true,
    model: 'seedance2.0'
  });
  const [prompt, setPrompt] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [currentBatchIds, setCurrentBatchIds] = useState<string[]>([]); // Tasks from same generation batch

  // Media files state
  const [firstFrameFiles, setFirstFrameFiles] = useState<MediaFile[]>([]);
  const [lastFrameFiles, setLastFrameFiles] = useState<MediaFile[]>([]);
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);

  const [sidebarWidth, setSidebarWidth] = useState(330); // Default width in pixels
  const [isResizing, setIsResizing] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dragError, setDragError] = useState<string | null>(null);

  // Ref for RichTextEditor to call insertFiles
  const editorRef = useRef<RichTextEditorHandle>(null);

  // API hooks
  const { generate, loading: generating, error: generateError } = useGenerate();
  const { tasks, loading: tasksLoading, refresh: refreshTasks, cancelTask, deleteTask } = useTasks();
  const { task: currentTask } = useTask(selectedTaskId);

  // Download handler
  const handleDownload = useCallback(async () => {
    if (!selectedTaskId) return;
    try {
      const result = await api.downloadVideo(selectedTaskId);
      setDownloadSuccess(result.path);
      setTimeout(() => setDownloadSuccess(null), 3000);
    } catch (error) {
      console.error('Download failed:', error);
    }
  }, [selectedTaskId]);

  // Copy prompt handler
  const handleCopyPrompt = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch((err) => {
      console.error('Copy failed:', err);
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (e) {
        console.error('Fallback copy failed:', e);
      }
      document.body.removeChild(textarea);
    });
  }, []);

  // Process dropped files and add to media files
  const processDroppedFiles = useCallback(async (droppedFiles: File[]) => {
    setDragError(null);

    // Convert files to base64 data URIs for API calls
    const filesWithDataUrls = await Promise.all(
      droppedFiles.map(async (file) => {
        const dataUrl = await fileToDataUrl(file);
        return { file, dataUrl };
      })
    );

    // Use functional state update to get latest mediaFiles
    setMediaFiles(prevFiles => {
      // Deduplicate: skip files that already exist (by name + type)
      const existingKeys = new Set(prevFiles.map(f => `${f.type}::${f.name}`));
      const uniqueItems = filesWithDataUrls.filter(({ file }) => {
        const type = file.type.startsWith('image/') ? 'image'
          : file.type.startsWith('video/') ? 'video'
          : file.type.startsWith('audio/') ? 'audio'
          : 'image';
        return !existingKeys.has(`${type}::${file.name}`);
      });

      if (uniqueItems.length === 0) {
        console.log('[App] processDroppedFiles: all files already exist, skipping');
        return prevFiles;
      }
      console.log('[App] processDroppedFiles: processing', uniqueItems.length, 'new files');

      const newMediaFiles: MediaFile[] = uniqueItems.map(({ file, dataUrl }) => {
        const type = file.type.startsWith('image/') ? 'image'
          : file.type.startsWith('video/') ? 'video'
          : file.type.startsWith('audio/') ? 'audio'
          : 'image';
        return {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          file,
          url: URL.createObjectURL(file), // Blob URL for UI
          dataUrl, // Base64 data URI for API
          type,
          name: file.name,
        };
      });

      // Count files for validation
      const currentImages = prevFiles.filter(f => f.type === 'image').length;
      const currentVideos = prevFiles.filter(f => f.type === 'video').length;
      const currentAudio = prevFiles.filter(f => f.type === 'audio').length;

      const newImages = newMediaFiles.filter(f => f.type === 'image').length;
      const newVideos = newMediaFiles.filter(f => f.type === 'video').length;
      const newAudio = newMediaFiles.filter(f => f.type === 'audio').length;

      // Validate multimodal combinations for all-around mode
      if (mode === 'all-around') {
        const totalImages = currentImages + newImages;
        const totalVideos = currentVideos + newVideos;
        const totalAudio = currentAudio + newAudio;

        if (totalAudio > 0 && totalImages === 0 && totalVideos === 0) {
          setDragError('音频必须配合图片或视频使用，不支持纯音频');
          return prevFiles;
        }
        if (totalImages > 9) {
          setDragError('最多支持9张图片');
          return prevFiles;
        }
        if (totalVideos > 3) {
          setDragError('最多支持3个视频');
          return prevFiles;
        }
        if (totalAudio > 3) {
          setDragError('最多支持3个音频');
          return prevFiles;
        }
      }

      return [...prevFiles, ...newMediaFiles];
    });
  }, [mode]);

  // Global drag handlers for the drop zone (browser only - Tauri handled in RichTextEditor)
  const handleGlobalDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  }, []);

  const handleGlobalDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only hide if leaving the main container
    const relatedTarget = e.relatedTarget as Node | null;
    const currentTarget = e.currentTarget as Node;
    if (!currentTarget.contains(relatedTarget)) {
      setIsDraggingOver(false);
    }
  }, []);

  // Unified drop handler - handles both editor and non-editor drops
  const handleGlobalDrop = useCallback(async (e: React.DragEvent) => {
    console.log('[App] handleGlobalDrop fired', {
      hasFiles: !!(e.dataTransfer?.files?.length),
      fileCount: e.dataTransfer?.files?.length || 0,
      targetTag: (e.target as HTMLElement)?.tagName,
      targetId: (e.target as HTMLElement)?.id,
      targetClass: (e.target as HTMLElement)?.className?.substring(0, 50),
    });
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files) as File[];
      console.log('[App] Files:', files.map(f => ({ name: f.name, type: f.type })));

      // Check if drop target is the RichTextEditor
      const target = e.target as HTMLElement;
      const editorContainer = target.closest('[data-editor-container]');
      console.log('[App] editorContainer found:', !!editorContainer);

      // Always call insertFiles if editor ref exists - user wants to insert tags
      if (editorRef.current) {
        console.log('[App] Calling editorRef.current.insertFiles');
        editorRef.current.insertFiles(files);
      }

      // Also update mediaFiles state (await for async base64 conversion)
      console.log('[App] Calling processDroppedFiles');
      await processDroppedFiles(files);
    }
  }, [processDroppedFiles]);

  // Clear drag error after 3 seconds
  useEffect(() => {
    if (dragError) {
      const timer = setTimeout(() => setDragError(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [dragError]);

  const modes = [
    { id: 'text-to-video' as GenerationMode, label: '文生视频' },
    { id: 'all-around' as GenerationMode, label: '全能参考' },
    { id: 'image-to-video' as GenerationMode, label: '首帧生成' },
    { id: 'first-last-frame' as GenerationMode, label: '首尾帧生成' },
  ];

  const aspectRatios = [
    { label: '21:9', ratio: '21:9' },
    { label: '16:9', ratio: '16:9' },
    { label: '4:3', ratio: '4:3' },
    { label: '1:1', ratio: '1:1' },
    { label: '3:4', ratio: '3:4' },
    { label: '9:16', ratio: '9:16' },
    { label: '智能', ratio: '1:1' },
  ];

  const formatTimeAgo = (dateStr: string): string => {
    // Parse the date - backend sends ISO format, convert to local time
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '刚刚';
    if (diffMins < 60) return `${diffMins}分钟前`;
    if (diffHours < 24) return `${diffHours}小时前`;
    if (diffDays < 7) return `${diffDays}天前`;

    // For older tasks, show full date
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    if (year === now.getFullYear()) {
      return `${month}-${day} ${hours}:${minutes}`;
    }
    return `${year}-${month}-${day}`;
  };

  // Calculate batch sizes for visual grouping
  const batchSizes: Record<string, number> = {};
  tasks.forEach(task => {
    if (task.batchId) {
      batchSizes[task.batchId] = (batchSizes[task.batchId] || 0) + 1;
    }
  });

  // Convert API tasks to history items format
  const historyItems = tasks.map(task => ({
    id: task.id,
    title: task.prompt.slice(0, 30) + (task.prompt.length > 30 ? '...' : ''),
    time: formatTimeAgo(task.createdAt),
    status: task.status,
    thumbnail: task.thumbnailUrl,
    batchId: task.batchId,
    batchSize: task.batchId ? batchSizes[task.batchId] || 1 : 1,
  }));

  const handleGenerate = async () => {
    if (!prompt.trim() && mediaFiles.length === 0 && firstFrameFiles.length === 0 && lastFrameFiles.length === 0) return;

    // Validate first-last-frame mode requires both images
    if (mode === 'first-last-frame') {
      if (firstFrameFiles.length === 0 || lastFrameFiles.length === 0) {
        alert('首尾帧模式需要同时上传首帧和尾帧图片');
        return;
      }
    }

    try {
      const ratioMap: Record<string, '16:9' | '9:16' | '1:1' | 'adaptive'> = {
        '21:9': 'adaptive',
        '16:9': '16:9',
        '4:3': 'adaptive',
        '1:1': '1:1',
        '3:4': 'adaptive',
        '9:16': '9:16',
        '智能': 'adaptive',
      };

      // Collect media URLs based on mode (use dataUrl for API, falls back to url)
      // For firstFrameFiles/lastFrameFiles, convert to dataUrl on the fly if needed
      let imageUrls: string[] = [];
      let videoUrls: string[] = [];
      let audioUrls: string[] = [];
      if (mode === 'first-last-frame') {
        imageUrls = await Promise.all([
          ...firstFrameFiles.map(async f => f.dataUrl || await fileToDataUrl(f.file)),
          ...lastFrameFiles.map(async f => f.dataUrl || await fileToDataUrl(f.file)),
        ]);
      } else if (mode === 'image-to-video') {
        imageUrls = await Promise.all(
          firstFrameFiles.map(async f => f.dataUrl || await fileToDataUrl(f.file))
        );
      } else if (mode === 'all-around') {
        imageUrls = mediaFiles.filter(f => f.type === 'image').map(f => f.dataUrl || f.url);
        videoUrls = mediaFiles.filter(f => f.type === 'video').map(f => f.dataUrl || f.url);
        audioUrls = mediaFiles.filter(f => f.type === 'audio').map(f => f.dataUrl || f.url);
      }

      // Build prompt with media URLs replacing markers
      const promptWithMedia = buildPromptWithMedia(prompt, mediaFiles);

      const result = await generate({
        mode,
        prompt: promptWithMedia,
        imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
        videoUrls: videoUrls.length > 0 ? videoUrls : undefined,
        audioUrls: audioUrls.length > 0 ? audioUrls : undefined,
        ratio: ratioMap[settings.aspectRatio] || '16:9',
        resolution: settings.resolution as '720p' | '1080p' | '2k',
        duration: settings.duration,
        generateAudio: settings.outputAudio,
        count: settings.count,
      });

      // Set up batch navigation for multiple videos
      const batchIds = (result as any).allTaskIds || [result.id];
      setCurrentBatchIds(batchIds);
      setSelectedTaskId(result.id);
      refreshTasks();

      // Clear uploaded files after generation
      clearUploadedFiles();
    } catch (error) {
      console.error('Generation failed:', error);
    }
  };

  const clearUploadedFiles = () => {
    firstFrameFiles.forEach(f => URL.revokeObjectURL(f.url));
    lastFrameFiles.forEach(f => URL.revokeObjectURL(f.url));
    mediaFiles.forEach(f => URL.revokeObjectURL(f.url));
    setFirstFrameFiles([]);
    setLastFrameFiles([]);
    setMediaFiles([]);
  };

  const handleNewTask = () => {
    setPrompt('');
    setSelectedTaskId(null);
    clearUploadedFiles();
  };

  const getCurrentModeLabel = () => {
    const m = modes.find(m => m.id === mode);
    return m?.label || '全能参考';
  };

  // Sidebar resize handler
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isResizing) {
      const newWidth = Math.max(200, Math.min(500, e.clientX));
      setSidebarWidth(newWidth);
    }
  }, [isResizing]);

  const handleMouseDown = useCallback(() => {
    setIsResizing(true);
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[#0f1115] text-white font-sans relative"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDragOver={handleGlobalDragOver}
      onDragLeave={handleGlobalDragLeave}
      onDrop={handleGlobalDrop}
    >
      {/* Drag and Drop Overlay */}
      {isDraggingOver && (
        <div
          className="absolute inset-0 z-[100] bg-[#0f1115]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-4 border-4 border-dashed border-blue-500"
        >
          <div className="w-20 h-20 rounded-full bg-blue-500/20 border-2 border-blue-500 flex items-center justify-center animate-pulse">
            <Upload className="w-10 h-10 text-blue-400" />
          </div>
          <div className="text-center">
            <p className="text-xl font-medium text-white">释放文件上传</p>
            <p className="text-sm text-white/60 mt-1">
              {mode === 'all-around' ? (
                <>
                  支持图片(0-9)、视频(0-3)、音频(0-3)
                  <br />
                  <span className="text-yellow-400/80">音频需配合图片或视频使用</span>
                </>
              ) : mode === 'image-to-video' ? (
                '支持上传首帧图片'
              ) : mode === 'first-last-frame' ? (
                '支持上传首帧和尾帧图片'
              ) : (
                '拖拽文件到此处上传'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Drag Error Toast */}
      {dragError && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-lg bg-red-500/90 text-white text-sm shadow-lg">
          {dragError}
        </div>
      )}
      {/* Task Sidebar */}
      <aside
        className="border-r border-white/5 bg-[#14161b] flex flex-col z-10 flex-shrink-0 h-full overflow-hidden"
        style={{ width: sidebarWidth }}
      >
        <div className="p-4 sm:p-6 border-b border-white/5 flex-shrink-0">
          <Button
            className="w-full bg-white text-[#0f1115] hover:bg-white/90 gap-2 h-10 sm:h-11 font-semibold text-sm sm:text-base"
            onClick={handleNewTask}
          >
            <Plus className="w-4 h-4" />
            <span>新建任务</span>
          </Button>
        </div>

        <HistoryList
          tasks={historyItems}
          loading={tasksLoading}
          selectedId={selectedTaskId}
          onSelectTask={(id: string) => {
            setSelectedTaskId(id);
            // When selecting from history, show just that single task
            // (batch navigation is only for newly generated tasks)
            if (!currentBatchIds.includes(id)) {
              setCurrentBatchIds([id]);
            }
          }}
          onRefresh={refreshTasks}
          onCancelTask={cancelTask}
          onDeleteTask={deleteTask}
          className="flex-1 min-h-0"
        />
      </aside>

      {/* Resize Handle */}
      <div
        className={cn(
          "w-1 cursor-col-resize bg-transparent hover:bg-blue-500/50 transition-colors flex-shrink-0",
          isResizing && "bg-blue-500/50"
        )}
        onMouseDown={handleMouseDown}
      />

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative bg-[#0f1115] dot-grid">
        {/* Header */}
        <header className="relative h-14 sm:h-16 flex items-center justify-between px-4 sm:px-6 border-b border-white/5 bg-[#0f1115]/90 backdrop-blur-md z-30 flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-lg font-semibold tracking-tight">工作台</span>
          </div>
          <SettingsPanel
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            trigger={
              <Button variant="ghost" size="icon" className="text-white/60 hover:text-white">
                <Settings2 className="w-5 h-5" />
              </Button>
            }
          />
        </header>

        {/* Video Display Area (Top) */}
        <div className="flex-[2] min-h-0 p-4 sm:p-4 lg:p-4 pb-2 flex flex-col items-center justify-center overflow-hidden">
          <div className="w-full max-w-6xl h-full flex items-center justify-center relative min-h-0">
            {/* Previous Button */}
            <button
              onClick={() => {
                const currentIndex = currentBatchIds.findIndex(id => id === selectedTaskId);
                if (currentIndex > 0) {
                  setSelectedTaskId(currentBatchIds[currentIndex - 1]);
                }
              }}
              className={cn(
                "absolute left-4 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 text-white transition-all",
                currentBatchIds.findIndex(id => id === selectedTaskId) <= 0 ? "opacity-30 cursor-not-allowed" : "opacity-60 hover:opacity-100"
              )}
              disabled={currentBatchIds.findIndex(id => id === selectedTaskId) <= 0}
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <Card className="w-full h-full aspect-video bg-[#1a1c21] border-white/10 flex items-center justify-center relative group overflow-hidden shadow-2xl">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5" />

              {/* Video player or placeholder */}
              {currentTask?.videoUrl ? (
                <div className="w-full h-full flex flex-col">
                  <VideoPreview
                    src={currentTask.videoUrl}
                    poster={currentTask.thumbnailUrl}
                    className="flex-1"
                    onDownload={handleDownload}
                  />
                  {/* Show prompt when viewing completed task */}
                  {currentTask.prompt && (
                    <div className="p-4 bg-[#1a1c21] border-t border-white/10 flex items-center gap-3">
                      <p className="text-sm text-white/80 flex-1">{currentTask.prompt}</p>
                      <button
                        onClick={() => handleCopyPrompt(currentTask.prompt)}
                        className="flex-shrink-0 p-1.5 rounded hover:bg-white/10 text-white/40 hover:text-white transition-colors"
                        title="复制提示词"
                      >
                        {copied ? (
                          <Check className="w-4 h-4 text-green-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : currentTask?.status === 'processing' ? (
                <div className="flex flex-col items-center gap-4">
                  <Loader2 className="w-12 h-12 animate-spin text-blue-400" />
                  <p className="text-white/60 text-sm">正在生成视频...</p>
                </div>
              ) : currentTask?.status === 'pending' ? (
                <div className="flex flex-col items-center gap-4">
                  <Clock className="w-12 h-12 text-yellow-400/60" />
                  <p className="text-white/60 text-sm">等待处理...</p>
                </div>
              ) : currentTask?.status === 'failed' ? (
                <div className="flex flex-col items-center gap-4">
                  <X className="w-12 h-12 text-red-400/60" />
                  <p className="text-white/60 text-sm">生成失败: {currentTask.error || '未知错误'}</p>
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center group-hover:scale-110 transition-transform duration-300 backdrop-blur-sm">
                  <Play className="w-8 h-8 fill-white text-white" />
                </div>
              )}
            </Card>

            {/* Next Button */}
            <button
              onClick={() => {
                const currentIndex = currentBatchIds.findIndex(id => id === selectedTaskId);
                if (currentIndex < currentBatchIds.length - 1) {
                  setSelectedTaskId(currentBatchIds[currentIndex + 1]);
                }
              }}
              className={cn(
                "absolute right-4 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 text-white transition-all",
                currentBatchIds.findIndex(id => id === selectedTaskId) >= currentBatchIds.length - 1 ? "opacity-30 cursor-not-allowed" : "opacity-60 hover:opacity-100"
              )}
              disabled={currentBatchIds.findIndex(id => id === selectedTaskId) >= currentBatchIds.length - 1}
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* Position Indicator */}
            {selectedTaskId && currentBatchIds.length > 1 && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/60 text-white text-sm">
                {currentBatchIds.findIndex(id => id === selectedTaskId) + 1} / {currentBatchIds.length}
              </div>
            )}

            {/* Download Success Toast */}
            {downloadSuccess && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-green-500/90 text-white text-sm">
                已下载到: {downloadSuccess}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Control Panel */}
        <div className="p-4 sm:p-4 lg:p-4 pt-2 z-20 flex-shrink-0">
          <Card className="bg-[#1a1c21]/80 backdrop-blur-xl border-white/10 shadow-2xl overflow-hidden">
            <div className="p-4 space-y-4">
              {/* Input Area with Upload Zones */}
              <div className="relative">
                {/* First-Last-Frame Mode: Two upload boxes */}
                {mode === 'first-last-frame' ? (
                  <div className="flex gap-4 items-start">
                    <div className="flex gap-2">
                      <div className="w-20 h-20">
                        <UploadZone
                          label="首帧"
                          accept="image/*"
                          files={firstFrameFiles}
                          onFilesChange={setFirstFrameFiles}
                          icon={ImageIcon}
                        />
                      </div>
                      <div className="w-20 h-20">
                        <UploadZone
                          label="尾帧"
                          accept="image/*"
                          files={lastFrameFiles}
                          onFilesChange={setLastFrameFiles}
                          icon={ImageIcon}
                        />
                      </div>
                    </div>
                    <div className="flex-1 py-2">
                      <textarea
                        placeholder="描述首帧到尾帧之间的画面变化..."
                        className="w-full bg-transparent border-none focus:ring-0 text-sm text-white placeholder:text-white/20 resize-none h-16"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                      />
                    </div>
                  </div>
                ) : mode === 'image-to-video' ? (
                  /* Image-to-Video Mode: Single first frame upload */
                  <div className="flex gap-4 items-start">
                    <div className="w-20 h-20">
                      <UploadZone
                        label="首帧"
                        accept="image/*"
                        files={firstFrameFiles}
                        onFilesChange={setFirstFrameFiles}
                        icon={ImageIcon}
                      />
                    </div>
                    <div className="flex-1 py-2">
                      <textarea
                        placeholder="描述你想要生成的画面内容..."
                        className="w-full bg-transparent border-none focus:ring-0 text-sm text-white placeholder:text-white/20 resize-none h-12"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  /* Text-to-Video and All-Around Mode */
                  <div className="flex flex-col gap-2">
                    {/* Media thumbnails preview */}
                    {mediaFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-1">
                        {mediaFiles.map((file, idx) => {
                          const FileIcon = file.type === 'video' ? FileVideo
                            : file.type === 'audio' ? FileAudio
                            : FileImage;
                          const label = file.type === 'image' ? `图片${idx + 1}`
                            : file.type === 'video' ? `视频${idx + 1}`
                            : `音频${idx + 1}`;

                          return (
                            <div
                              key={file.id}
                              className="relative group flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10 hover:border-white/20 transition-colors"
                            >
                              {file.type === 'image' ? (
                                <img src={file.url} alt="" className="w-8 h-8 rounded object-cover" />
                              ) : (
                                <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center">
                                  <FileIcon className="w-4 h-4 text-white/60" />
                                </div>
                              )}
                              <span className="text-xs text-white/70">{label}</span>
                              <button
                                onClick={() => {
                                  URL.revokeObjectURL(file.url);
                                  setMediaFiles(prev => prev.filter(f => f.id !== file.id));
                                }}
                                className="w-4 h-4 flex items-center justify-center rounded-full bg-white/10 hover:bg-red-500/50 text-white/50 hover:text-white transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Editor row */}
                    <div className="flex gap-4 items-start">
                      {/* Rich Text Editor with inline media support */}
                      <div className="flex-1">
                        <RichTextEditor
                          ref={editorRef}
                          value={prompt}
                          onChange={setPrompt}
                          mediaItems={mediaFiles.map(toMediaItem)}
                          onMediaAdd={async (items) => {
                            // Add new media items to mediaFiles with dataUrl for API calls
                            const newFiles = await Promise.all(
                              items.map(async (item) => {
                                const mf = toMediaFile(item);
                                // Generate dataUrl if not already present
                                if (!mf.dataUrl && mf.file && mf.file.size > 0) {
                                  mf.dataUrl = await fileToDataUrl(mf.file);
                                }
                                return mf;
                              })
                            );
                            setMediaFiles(prev => [...prev, ...newFiles]);
                          }}
                          onMediaRemove={(id) => {
                            // Remove media from mediaFiles
                            setMediaFiles(prev => {
                              const file = prev.find(f => f.id === id);
                              if (file) URL.revokeObjectURL(file.url);
                              return prev.filter(f => f.id !== id);
                            });
                          }}
                          placeholder={mode === 'all-around'
                            ? "描述画面内容，拖入图片、视频、音频到此处..."
                            : "描述你想要生成的画面内容"
                          }
                          onDragOver={handleGlobalDragOver}
                          onDragLeave={handleGlobalDragLeave}
                          onDrop={handleGlobalDrop}
                          isDraggingOver={isDraggingOver}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Settings Bar */}
              <div className="flex items-center justify-between pt-2 border-t border-white/5">
                <div className="flex items-center gap-4">
                  {/* Model Selection */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs gap-2 text-white/60 bg-white/5 border border-white/5 hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <Zap className="w-3 h-3 text-yellow-500/80" />
                        <span>{settings.model}</span>
                        <ChevronDown className="w-3 h-3 opacity-50" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="bg-[#1a1c20] border-white/10 text-white min-w-[140px]">
                      <DropdownMenuItem
                        onClick={() => setSettings({ ...settings, model: 'seedance2.0' })}
                        className={cn("text-xs cursor-pointer", settings.model === 'seedance2.0' && "bg-white/10")}
                      >
                        seedance2.0
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setSettings({ ...settings, model: 'seedance 2.0 fast' })}
                        className={cn("text-xs cursor-pointer", settings.model === 'seedance 2.0 fast' && "bg-white/10")}
                      >
                        seedance 2.0 fast
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Reference Generation Dropdown - Connected to mode */}
                  <DropdownMenu>
                    <DropdownMenuTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-xs text-white/60 hover:text-white gap-2 bg-white/5 border border-white/5")}>
                      <Video className="w-3 h-3" />
                      <span>{getCurrentModeLabel()}</span>
                      <ChevronDown className="w-3 h-3 opacity-40" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="bg-[#1a1c21] border-white/10 text-white">
                      {modes.map(m => (
                        <DropdownMenuItem
                          key={m.id}
                          onClick={() => {
                            setMode(m.id);
                            // Clear mode-specific files when switching
                            clearUploadedFiles();
                          }}
                          className={cn(
                            "focus:bg-white/10 focus:text-white cursor-pointer",
                            mode === m.id && "bg-white/10"
                          )}
                        >
                          {m.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Smart Aspect Ratio Popover */}
                  <Popover>
                    <PopoverTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-xs text-white/60 hover:text-white gap-2 bg-white/5 border border-white/5")}>
                      <Settings2 className="w-3 h-3" />
                      <span>{settings.aspectRatio}比例 · {settings.resolution} · {settings.durationMode === 'smart' ? '智能' : (settings.duration || 5) + 's'} · {settings.count}条</span>
                    </PopoverTrigger>
                    <PopoverContent className="w-[420px] h-[520px] bg-[#1a1c21] border-white/10 p-6 shadow-2xl flex flex-col" side="top" align="center" sideOffset={12}>
                      <div className="flex-1 flex flex-col justify-between">
                        <div className="space-y-4">
                          <Label className="text-xs text-white/40 font-medium">视频比例</Label>
                          <div className="flex justify-between gap-1">
                            {aspectRatios.map((ar) => (
                              <AspectRatioOption
                                key={ar.label}
                                label={ar.label}
                                ratio={ar.ratio}
                                active={settings.aspectRatio === ar.label}
                                onClick={() => setSettings({ ...settings, aspectRatio: ar.label })}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="space-y-4">
                          <Label className="text-xs text-white/40 font-medium">分辨率</Label>
                          <div className="flex gap-2 p-1 bg-white/5 rounded-lg border border-white/5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn("flex-1 text-xs h-8", settings.resolution === '720p' ? "bg-white/10 text-white" : "text-white/40")}
                              onClick={() => setSettings({ ...settings, resolution: '720p' })}
                            >
                              720p
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn("flex-1 text-xs h-8", settings.resolution === '1080p' ? "bg-white/10 text-white" : "text-white/40")}
                              onClick={() => setSettings({ ...settings, resolution: '1080p' })}
                            >
                              1080p
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn("flex-1 text-xs h-8", settings.resolution === '2k' ? "bg-white/10 text-white" : "text-white/40")}
                              onClick={() => setSettings({ ...settings, resolution: '2k' })}
                            >
                              2k
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <Label className="text-xs text-white/40 font-medium">视频时长</Label>
                          <div className="flex gap-2 p-1 bg-white/5 rounded-lg border border-white/5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn("flex-1 text-xs h-8", settings.durationMode === 'seconds' ? "bg-white/10 text-white" : "text-white/40")}
                              onClick={() => setSettings({ ...settings, durationMode: 'seconds' })}
                            >
                              按秒数
                            </Button>
                            <div className="flex-1 relative group">
                              <Button
                                variant="ghost"
                                size="sm"
                                className={cn("w-full text-xs h-8", settings.durationMode === 'smart' ? "bg-white/10 text-white" : "text-white/40")}
                                onClick={() => setSettings({ ...settings, durationMode: 'smart' })}
                              >
                                智能时长
                              </Button>
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-64 p-3 bg-[#1a1c21] border border-white/10 rounded-lg shadow-2xl text-[11px] leading-relaxed text-white/80 opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 transform translate-y-2 group-hover:translate-y-0 z-50">
                                由模型自主选择合适的视频长度（4-15秒之间）
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-[#1a1c21]" />
                              </div>
                            </div>
                          </div>

                          <div className="min-h-16">
                            <AnimatePresence mode="wait">
                              {settings.durationMode === 'seconds' && (
                                <motion.div
                                  key="slider"
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="space-y-4 pt-2 overflow-hidden"
                                >
                                  <div className="flex items-center justify-between">
                                    <Label className="text-xs text-white/40 font-medium">视频时长</Label>
                                    <span className="text-xs text-white font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5">{settings.duration} 秒</span>
                                  </div>
                                  <Slider
                                    value={[settings.duration]}
                                    max={15}
                                    min={4}
                                    step={1}
                                    onValueChange={(v) => {
                                      const val = Array.isArray(v) ? v[0] : v;
                                      if (typeof val === 'number') {
                                        setSettings({ ...settings, duration: val });
                                      }
                                    }}
                                    className="py-2"
                                  />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs text-white/40 font-medium">选择生成数量</Label>
                            <span className="text-xs text-white font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5">{settings.count} 条</span>
                          </div>
                          <Slider
                            value={[settings.count]}
                            max={5}
                            min={1}
                            step={1}
                            onValueChange={(v) => {
                              const val = Array.isArray(v) ? v[0] : v;
                              if (typeof val === 'number') {
                                setSettings({ ...settings, count: val });
                              }
                            }}
                            className="py-4"
                          />
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>

                  {/* Audio Toggle */}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSettings({ ...settings, outputAudio: !settings.outputAudio })}
                    className={cn(
                      "text-xs gap-2 transition-colors",
                      settings.outputAudio ? "text-blue-400 bg-blue-500/10 border border-blue-500/20" : "text-white/40 bg-white/5 border border-white/5"
                    )}
                  >
                    {settings.outputAudio ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                    <span>输出声音</span>
                  </Button>
                </div>

                <div className="flex items-center gap-4">
                  {generateError && (
                    <div className="text-xs text-red-400">{generateError}</div>
                  )}
                  <Button
                    size="icon"
                    className="rounded-full bg-white text-[#0f1115] hover:bg-white/90 shadow-lg shadow-white/10 disabled:opacity-50"
                    onClick={handleGenerate}
                    disabled={generating || (!prompt.trim() && mediaFiles.length === 0 && firstFrameFiles.length === 0)}
                  >
                    {generating ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <ArrowUp className="w-5 h-5" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
