import { useState, useRef, useEffect, useCallback } from "react";
import { Paperclip, X, Download, Upload, ChevronLeft, ChevronRight, FileText, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Attachment {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  createdAt: string;
  uploadedBy: string;
  uploadedByName: string;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_FILES = 10;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(type: string) {
  return type.startsWith("image/");
}

// ── Lightbox ─────────────────────────────────────────────────────────────────
interface LightboxProps {
  images: Attachment[];
  initialIndex: number;
  onClose: () => void;
}

function Lightbox({ images, initialIndex, onClose }: LightboxProps) {
  const [idx, setIdx] = useState(initialIndex);

  const prev = useCallback(() => setIdx((i) => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIdx((i) => (i + 1) % images.length), [images.length]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose, prev, next]);

  const img = images[idx];

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.92)" }}
      onClick={onClose}
    >
      <button onClick={onClose} className="absolute right-4 top-4 text-white/60 hover:text-white transition-colors z-10">
        <X size={24} />
      </button>
      {images.length > 1 && (
        <>
          <button
            onClick={(e) => { e.stopPropagation(); prev(); }}
            className="absolute left-4 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); next(); }}
            className="absolute right-4 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}
      <img
        src={img.dataUrl}
        alt={img.name}
        className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-xs text-white/50">
        {img.name} · {formatBytes(img.size)}
        {images.length > 1 && ` · ${idx + 1} / ${images.length}`}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
interface FileAttachmentsProps {
  taskId: string;
  attachments: Attachment[];
  onChange: (attachments: Attachment[]) => void;
  uploadedBy: string;
  uploadedByName: string;
  readOnly?: boolean;
}

export default function FileAttachments({ taskId, attachments, onChange, uploadedBy, uploadedByName, readOnly }: FileAttachmentsProps) {
  const [dragging, setDragging] = useState(false);
  const [lightbox, setLightbox] = useState<{ images: Attachment[]; idx: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imageAttachments = attachments.filter((a) => isImage(a.type));

  const processFiles = useCallback(async (files: File[]) => {
    if (attachments.length >= MAX_FILES) {
      alert(`Maximum ${MAX_FILES} files per task.`);
      return;
    }
    setUploading(true);
    const toAdd: Attachment[] = [];
    for (const file of files.slice(0, MAX_FILES - attachments.length)) {
      if (file.size > MAX_FILE_SIZE) {
        alert(`"${file.name}" exceeds 5MB limit and was skipped.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target!.result as string);
        reader.readAsDataURL(file);
      });
      toAdd.push({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        type: file.type,
        dataUrl,
        createdAt: new Date().toISOString(),
        uploadedBy,
        uploadedByName,
      });
    }
    onChange([...attachments, ...toAdd]);
    setUploading(false);
  }, [attachments, onChange, uploadedBy, uploadedByName]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    processFiles(Array.from(e.dataTransfer.files));
  }, [processFiles]);

  const handleRemove = (id: string) => {
    onChange(attachments.filter((a) => a.id !== id));
  };

  const handleDownload = (a: Attachment) => {
    const link = document.createElement("a");
    link.href = a.dataUrl;
    link.download = a.name;
    link.click();
  };

  const openLightbox = (att: Attachment) => {
    const images = attachments.filter((a) => isImage(a.type));
    const idx = images.findIndex((a) => a.id === att.id);
    setLightbox({ images, idx });
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Paperclip size={12} className="text-muted-foreground" />
        <label className="text-xs text-muted-foreground uppercase tracking-wide font-medium">
          Attachments {attachments.length > 0 && `(${attachments.length}/${MAX_FILES})`}
        </label>
        {!readOnly && attachments.length < MAX_FILES && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="ml-auto flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
          >
            <Upload size={10} /> Attach file
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx,.txt,.xls,.xlsx,.csv,.zip"
        className="hidden"
        onChange={(e) => { if (e.target.files) processFiles(Array.from(e.target.files)); e.target.value = ""; }}
      />

      {uploading && (
        <p className="mb-2 text-xs text-muted-foreground">Uploading...</p>
      )}

      {/* Attachment grid */}
      {attachments.length > 0 && (
        <div className="space-y-1.5">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="group flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 hover:bg-accent/30 transition-colors"
            >
              {/* Thumbnail or icon */}
              {isImage(att.type) ? (
                <button
                  type="button"
                  onClick={() => openLightbox(att)}
                  className="shrink-0 h-10 w-10 rounded overflow-hidden border border-border hover:ring-1 hover:ring-primary/50 transition-all"
                >
                  <img src={att.dataUrl} alt={att.name} className="h-full w-full object-cover" />
                </button>
              ) : (
                <div className="shrink-0 flex h-10 w-10 items-center justify-center rounded border border-border bg-secondary">
                  <FileText size={16} className="text-muted-foreground" />
                </div>
              )}

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{att.name}</p>
                <p className="text-[10px] text-muted-foreground">{formatBytes(att.size)} · {att.uploadedByName}</p>
              </div>

              {/* Actions — show on hover */}
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => handleDownload(att)}
                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
                  title="Download"
                >
                  <Download size={12} />
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleRemove(att.id)}
                    className="flex h-6 w-6 items-center justify-center rounded hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
                    title="Remove"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {lightbox && (
        <Lightbox images={lightbox.images} initialIndex={lightbox.idx} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}
