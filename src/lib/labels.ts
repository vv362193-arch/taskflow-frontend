// Labels system — predefined + custom labels stored in localStorage

export interface Label {
  id: string;
  name: string;
  color: string;
  bgClass: string;
  textClass: string;
  isCustom?: boolean;
}

const PRESET_COLORS: { color: string; bgClass: string; textClass: string }[] = [
  { color: "red", bgClass: "bg-red-500/15", textClass: "text-red-400" },
  { color: "indigo", bgClass: "bg-indigo-500/15", textClass: "text-indigo-400" },
  { color: "pink", bgClass: "bg-pink-500/15", textClass: "text-pink-400" },
  { color: "emerald", bgClass: "bg-emerald-500/15", textClass: "text-emerald-400" },
  { color: "cyan", bgClass: "bg-cyan-500/15", textClass: "text-cyan-400" },
  { color: "amber", bgClass: "bg-amber-500/15", textClass: "text-amber-400" },
  { color: "slate", bgClass: "bg-slate-500/15", textClass: "text-slate-400" },
];

export const COLOR_OPTIONS = PRESET_COLORS;

export function getColorClasses(color: string): { bgClass: string; textClass: string } {
  const preset = PRESET_COLORS.find((c) => c.color === color);
  if (preset) return { bgClass: preset.bgClass, textClass: preset.textClass };
  return { bgClass: "bg-slate-500/15", textClass: "text-slate-400" };
}

const DEFAULT_LABELS: Label[] = [
  { id: "label_bug", name: "Bug", color: "red", bgClass: "bg-red-500/15", textClass: "text-red-400" },
  { id: "label_feature", name: "Feature", color: "indigo", bgClass: "bg-indigo-500/15", textClass: "text-indigo-400" },
  { id: "label_design", name: "Design", color: "pink", bgClass: "bg-pink-500/15", textClass: "text-pink-400" },
  { id: "label_backend", name: "Backend", color: "emerald", bgClass: "bg-emerald-500/15", textClass: "text-emerald-400" },
  { id: "label_frontend", name: "Frontend", color: "cyan", bgClass: "bg-cyan-500/15", textClass: "text-cyan-400" },
  { id: "label_improvement", name: "Improvement", color: "amber", bgClass: "bg-amber-500/15", textClass: "text-amber-400" },
  { id: "label_docs", name: "Documentation", color: "slate", bgClass: "bg-slate-500/15", textClass: "text-slate-400" },
];

const LABELS_KEY = "taskflow_labels";

function loadLabels(): Label[] {
  try {
    const stored = JSON.parse(localStorage.getItem(LABELS_KEY) || "null");
    if (stored) return stored;
  } catch {}
  // First time — seed defaults
  localStorage.setItem(LABELS_KEY, JSON.stringify(DEFAULT_LABELS));
  return DEFAULT_LABELS;
}

function saveLabels(labels: Label[]) {
  localStorage.setItem(LABELS_KEY, JSON.stringify(labels));
}

export const labelsApi = {
  list: async () => {
    return { data: loadLabels() };
  },
  create: async (data: { name: string; color: string }) => {
    const labels = loadLabels();
    const classes = getColorClasses(data.color);
    const label: Label = {
      id: `label_${crypto.randomUUID().slice(0, 8)}`,
      name: data.name,
      color: data.color,
      bgClass: classes.bgClass,
      textClass: classes.textClass,
      isCustom: true,
    };
    labels.push(label);
    saveLabels(labels);
    return { data: label };
  },
  delete: async (id: string) => {
    let labels = loadLabels();
    labels = labels.filter((l) => l.id !== id);
    saveLabels(labels);
    return { data: null };
  },
};
