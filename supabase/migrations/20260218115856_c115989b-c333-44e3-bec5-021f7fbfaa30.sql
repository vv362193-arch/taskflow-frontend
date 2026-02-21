
-- Create tasks table
CREATE TABLE public.tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  assignee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  deadline DATE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- RLS: only project members can read tasks
CREATE POLICY "Project members can view tasks"
ON public.tasks FOR SELECT
TO authenticated
USING (public.is_project_member(auth.uid(), project_id));

-- RLS: only project members can create tasks
CREATE POLICY "Project members can create tasks"
ON public.tasks FOR INSERT
TO authenticated
WITH CHECK (public.is_project_member(auth.uid(), project_id));

-- RLS: only project members can update tasks
CREATE POLICY "Project members can update tasks"
ON public.tasks FOR UPDATE
TO authenticated
USING (public.is_project_member(auth.uid(), project_id));

-- RLS: only project members can delete tasks
CREATE POLICY "Project members can delete tasks"
ON public.tasks FOR DELETE
TO authenticated
USING (public.is_project_member(auth.uid(), project_id));

-- Index for performance
CREATE INDEX idx_tasks_project_status ON public.tasks (project_id, status);
