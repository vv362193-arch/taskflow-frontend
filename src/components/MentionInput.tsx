import { useState, useRef, useEffect, useCallback } from "react";
import { ProjectMember } from "@/hooks/useProjects";
import { cn } from "@/lib/utils";

interface MentionEntry {
  userId: string;
  name: string;
}

interface Props {
  value: string;
  onChange: (value: string, mentions: MentionEntry[]) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  members: ProjectMember[];
  placeholder?: string;
  className?: string;
  rows?: number;
}

export interface MentionRef {
  focus: () => void;
}

function renderMentionsAsHTML(text: string): string {
  return text.replace(/@([^\s@,]+(?:\s[^\s@,]+)*)/g, (match) =>
    `<span class="text-primary font-medium">${match}</span>`
  );
}

export default function MentionInput({ value, onChange, onKeyDown, members, placeholder, className, rows = 2 }: Props) {
  const [showDropdown, setShowDropdown] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStart, setMentionStart] = useState<number>(-1);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mentions, setMentions] = useState<MentionEntry[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const filteredMembers = members
    .filter((m) => {
      const name = m.profile?.name || m.profile?.email || "";
      return name.toLowerCase().includes(mentionQuery.toLowerCase());
    })
    .slice(0, 5);

  const insertMention = useCallback(
    (member: ProjectMember) => {
      const name = member.profile?.name || member.profile?.email || "Unknown";
      const before = value.slice(0, mentionStart);
      const after = value.slice(mentionStart + 1 + mentionQuery.length);
      const newValue = `${before}@${name} ${after}`;
      const newMention: MentionEntry = { userId: member.user_id, name };
      const updatedMentions = [...mentions.filter((m) => m.userId !== member.user_id), newMention];
      setMentions(updatedMentions);
      onChange(newValue, updatedMentions);
      setShowDropdown(false);
      setMentionQuery("");
      setMentionStart(-1);
      // Restore focus
      setTimeout(() => {
        const ta = textareaRef.current;
        if (ta) {
          const pos = before.length + name.length + 2;
          ta.focus();
          ta.setSelectionRange(pos, pos);
        }
      }, 0);
    },
    [value, mentionStart, mentionQuery, mentions, onChange]
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    const cursor = e.target.selectionStart ?? 0;

    // Detect @ trigger
    const textBeforeCursor = newVal.slice(0, cursor);
    const atIndex = textBeforeCursor.lastIndexOf("@");
    if (atIndex !== -1) {
      const textAfterAt = textBeforeCursor.slice(atIndex + 1);
      // Only trigger if no space in query
      if (!textAfterAt.includes(" ") && (atIndex === 0 || /\s/.test(newVal[atIndex - 1]))) {
        setMentionStart(atIndex);
        setMentionQuery(textAfterAt);
        setShowDropdown(true);
        setSelectedIndex(0);
      } else {
        setShowDropdown(false);
      }
    } else {
      setShowDropdown(false);
    }

    // Recalculate mentions still present in text
    const stillPresent = mentions.filter((m) => newVal.includes(`@${m.name}`));
    setMentions(stillPresent);
    onChange(newVal, stillPresent);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showDropdown && filteredMembers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % filteredMembers.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + filteredMembers.length) % filteredMembers.length);
        return;
      }
      if (e.key === "Enter" && showDropdown) {
        e.preventDefault();
        insertMention(filteredMembers[selectedIndex]);
        return;
      }
      if (e.key === "Escape") {
        setShowDropdown(false);
        return;
      }
    }
    onKeyDown?.(e);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (textareaRef.current && !textareaRef.current.closest(".mention-wrapper")?.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="mention-wrapper relative flex-1">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={rows}
        className={cn(
          "w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 resize-none min-h-[36px] transition-colors duration-200",
          className
        )}
      />

      {/* Mention dropdown */}
      {showDropdown && filteredMembers.length > 0 && (
        <div className="mention-dropdown absolute bottom-full left-0 mb-1 z-50 min-w-[180px] max-w-[280px] rounded-lg border border-border bg-popover shadow-xl overflow-hidden">
          {filteredMembers.map((m, idx) => {
            const name = m.profile?.name || m.profile?.email || "Unknown";
            const initial = name.charAt(0).toUpperCase();
            return (
              <button
                key={m.user_id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(m);
                }}
                className={cn(
                  "flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors text-left",
                  idx === selectedIndex ? "bg-accent text-accent-foreground" : "hover:bg-accent/50 text-foreground"
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[10px] font-semibold text-primary">
                  {initial}
                </span>
                <span className="truncate">{name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Render comment text with @mentions highlighted */
export function CommentText({ text, mentions }: { text: string; mentions?: MentionEntry[] }) {
  if (!mentions?.length) {
    return <p className="text-xs text-muted-foreground mt-0.5 break-words">{text}</p>;
  }

  // Split text by mention patterns
  const parts: Array<{ type: "text" | "mention"; content: string }> = [];
  let remaining = text;

  // Sort mentions by position in text
  const sortedMentions = [...mentions].sort((a, b) => {
    return text.indexOf(`@${a.name}`) - text.indexOf(`@${b.name}`);
  });

  sortedMentions.forEach((m) => {
    const tag = `@${m.name}`;
    const idx = remaining.indexOf(tag);
    if (idx !== -1) {
      if (idx > 0) parts.push({ type: "text", content: remaining.slice(0, idx) });
      parts.push({ type: "mention", content: tag });
      remaining = remaining.slice(idx + tag.length);
    }
  });
  if (remaining) parts.push({ type: "text", content: remaining });

  return (
    <p className="text-xs text-muted-foreground mt-0.5 break-words">
      {parts.map((p, i) =>
        p.type === "mention" ? (
          <span key={i} className="text-primary font-medium cursor-pointer hover:underline">
            {p.content}
          </span>
        ) : (
          <span key={i}>{p.content}</span>
        )
      )}
    </p>
  );
}
