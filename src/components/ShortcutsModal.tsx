import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface ShortcutsModalProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

interface ShortcutGroup {
  heading: string;
  items: { keys: string[]; description: string }[];
}

const GROUPS: ShortcutGroup[] = [
  {
    heading: "Global",
    items: [
      { keys: ["⌘", "K"], description: "Open Command Palette" },
      { keys: ["⌘", "N"], description: "New task (on board)" },
      { keys: ["⌘", "⇧", "N"], description: "New project" },
      { keys: ["?"], description: "Show shortcuts" },
      { keys: ["Esc"], description: "Close modal / palette" },
    ],
  },
  {
    heading: "Navigation (press G then key)",
    items: [
      { keys: ["G", "D"], description: "Go to Dashboard" },
      { keys: ["G", "P"], description: "Go to Projects" },
      { keys: ["G", "B"], description: "Go to Board" },
      { keys: ["G", "A"], description: "Go to Analytics" },
    ],
  },
  {
    heading: "Board (no modal open)",
    items: [
      { keys: ["F"], description: "Focus search input" },
      { keys: ["N"], description: "New task" },
      { keys: ["1"], description: 'Filter "To Do"' },
      { keys: ["2"], description: 'Filter "In Progress"' },
      { keys: ["3"], description: 'Filter "Review"' },
      { keys: ["4"], description: 'Filter "Done"' },
      { keys: ["0"], description: "Show all columns" },
    ],
  },
];

function Key({ label }: { label: string }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded border border-border bg-muted px-2 py-0.5 font-mono text-sm font-medium text-foreground leading-none">
      {label}
    </kbd>
  );
}

export default function ShortcutsModal({ open, onOpenChange }: ShortcutsModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border border-border bg-card">
        <DialogHeader>
          <DialogTitle className="text-foreground">Keyboard Shortcuts</DialogTitle>
        </DialogHeader>
        <div className="mt-2 space-y-5 max-h-[60vh] overflow-y-auto scrollbar-hide pr-1">
          {GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.heading}
              </p>
              <div className="space-y-0.5">
                {group.items.map(({ keys, description }) => (
                  <div
                    key={description}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent transition-colors"
                  >
                    <span className="text-sm text-foreground">{description}</span>
                    <div className="flex items-center gap-1">
                      {keys.map((k, i) => (
                        <Key key={i} label={k} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
