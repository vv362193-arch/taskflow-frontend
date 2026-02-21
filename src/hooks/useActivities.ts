import { useState, useEffect } from "react";
import { getActivities, ActivityEvent } from "@/lib/activity";

export function useActivities() {
  const [activities, setActivities] = useState<ActivityEvent[]>(() => getActivities());

  useEffect(() => {
    const handler = () => setActivities(getActivities());
    window.addEventListener("taskflow_activity_updated", handler);
    return () => window.removeEventListener("taskflow_activity_updated", handler);
  }, []);

  return activities;
}
