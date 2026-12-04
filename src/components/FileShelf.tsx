import React, { useRef } from 'react';
import { FolderOpen, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import { PinnedFileItem } from '../types/island';

interface FileShelfProps {
  files: PinnedFileItem[];
  isDraggingOver: boolean;
  onPickFiles: () => void;
  onRemoveFile: (path: string) => void;
  onClearFiles: () => void;
  onOpenFile: (path: string) => void;
  onRevealFile: (path: string) => void;
  onStartNativeDrag: (path: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FileShelf: React.FC<FileShelfProps> = ({
  files,
  isDraggingOver,
  onPickFiles,
  onRemoveFile,
  onClearFiles,
  onOpenFile,
  onRevealFile,
  onStartNativeDrag
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!scrollRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      scrollRef.current.scrollLeft += e.deltaY;
    }
  };

  if (files.length === 0 || isDraggingOver) {
    return (
      <div
        className={`h-[100px] w-full rounded-xl border border-dashed transition-colors flex flex-col items-center justify-center gap-1.5 px-4 text-center ${
          isDraggingOver
            ? 'border-indigo-400 bg-indigo-500/15 text-indigo-100'
            : 'border-white/15 bg-white/[0.03] text-zinc-300'
        }`}
      >
        <UploadCloud
          className={`w-5 h-5 ${isDraggingOver ? 'text-indigo-300 animate-bounce' : 'text-zinc-400'}`}
        />
        <p className="text-[11.5px] font-medium leading-tight">
          {isDraggingOver
            ? 'Release to pin files onto your Notch Shelf'
            : 'Drop files here to hold & drag into any app'}
        </p>
        {!isDraggingOver && (
          <button
            type="button"
            onClick={onPickFiles}
            className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10.5px] font-medium text-zinc-200 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Browse Files
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-between h-[100px] w-full">
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        className="flex items-center gap-2 overflow-x-auto no-scrollbar h-[74px] py-0.5"
      >
        {files.map((file) => (
          <div
            key={file.id}
            draggable
            onDragStart={(e) => {
              e.preventDefault();
              onStartNativeDrag(file.path);
            }}
            onDoubleClick={() => onOpenFile(file.path)}
            onContextMenu={(e) => {
              e.preventDefault();
              onRevealFile(file.path);
            }}
            title={`${file.name}\nDrag out to drop into another app\nDouble-click to open • Right-click to show in Explorer`}
            className="group relative w-[98px] h-[70px] shrink-0 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 py-2 flex flex-col justify-between cursor-grab active:cursor-grabbing transition-colors"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveFile(file.path);
              }}
              className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-4 h-4 rounded-full bg-black/80 hover:bg-red-500/80 text-zinc-300 hover:text-white flex items-center justify-center transition-all"
              title="Unpin file"
            >
              <X className="w-2.5 h-2.5" />
            </button>

            <div className="flex items-center gap-1.5">
              <img
                src={file.iconDataUrl}
                alt={file.ext}
                className="w-5 h-5 object-contain shrink-0"
                draggable={false}
              />
              <span className="text-[9px] font-semibold tracking-wider uppercase px-1 py-[0.5px] rounded bg-white/10 text-zinc-300 truncate">
                {file.ext}
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-[10.5px] font-medium text-zinc-100 truncate leading-tight">
                {file.name}
              </p>
              <p className="text-[9px] text-zinc-500 truncate leading-tight">
                {formatBytes(file.size) || 'Folder'}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between h-[22px] text-[10px] text-zinc-400 px-0.5">
        <span className="truncate inline-flex items-center gap-1 text-zinc-500">
          <FolderOpen className="w-3 h-3 shrink-0" />
          Drag card out to drop • Double-click to open
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onPickFiles}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 transition-colors"
          >
            <Plus className="w-2.5 h-2.5" />
            Add
          </button>
          <button
            type="button"
            onClick={onClearFiles}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/[0.06] hover:bg-red-500/25 text-zinc-400 hover:text-red-200 transition-colors"
          >
            <Trash2 className="w-2.5 h-2.5" />
            Clear
          </button>
        </div>
      </div>
    </div>
  );
};
