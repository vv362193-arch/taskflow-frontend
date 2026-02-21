import { useDraggable } from "@dnd-kit/core";
import { Task } from "@/hooks/useTasks";
import { TaskCardContent } from "@/components/TaskCard";

interface Props {
  task: Task;
  onClick: () => void;
  assigneeName?: string;
  assigneeNames?: string[];
  isDragging?: boolean;
  compact?: boolean;
}

export default function DraggableTaskCard({ task, onClick, assigneeName, assigneeNames, isDragging, compact }: Props) {
  const { attributes, listeners, setNodeRef, transform, isDragging: dndIsDragging } = useDraggable({
    id: task.id,
    data: { task },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const dragging = isDragging || dndIsDragging;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={`touch-none select-none cursor-grab active:cursor-grabbing ${
        dragging
          ? "opacity-30 scale-[0.98]"
          : "transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md hover:shadow-black/20"
      }`}
    >
      <TaskCardContent
        task={task}
        assigneeName={assigneeName}
        assigneeNames={assigneeNames}
        compact={compact}
      />
    </div>
  );
}
