import { useState, useCallback, useEffect } from 'react';
import api, { TaskResponse, GenerateRequest, Settings, ContinuousRequest, ConcatRequest } from '../lib/api';

export function useGenerate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [task, setTask] = useState<TaskResponse | null>(null);

  const generate = useCallback(async (request: GenerateRequest) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.generate(request);
      setTask(result);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { generate, loading, error, task };
}

export function useTasks(initialStatus?: string) {
  const [tasks, setTasks] = useState<TaskResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTasks = useCallback(async (status?: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.getTasks(status);
      setTasks(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch tasks';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks(initialStatus);
  }, [fetchTasks, initialStatus]);

  const refresh = useCallback(() => {
    fetchTasks(initialStatus);
  }, [fetchTasks, initialStatus]);

  const cancelTask = useCallback(async (taskId: string) => {
    const updated = await api.cancelTask(taskId);
    setTasks(prev =>
      prev.map(t => (t.id === taskId ? updated : t))
    );
    return updated;
  }, []);

  const deleteTask = useCallback(async (taskId: string) => {
    await api.deleteTask(taskId);
    setTasks(prev => prev.filter(t => t.id !== taskId));
  }, []);

  const archiveTasks = useCallback(async (taskIds: string[]) => {
    await api.archiveTasks(taskIds);
    setTasks(prev => prev.filter(t => !taskIds.includes(t.id)));
  }, []);

  return {
    tasks,
    loading,
    error,
    refresh,
    cancelTask,
    deleteTask,
    archiveTasks,
  };
}

export function useTask(taskId: string | null, pollInterval = 3000) {
  const [task, setTask] = useState<TaskResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) {
      setTask(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    let intervalId: number | null = null;

    const fetchTask = async () => {
      try {
        const result = await api.getTask(taskId);
        if (mounted) {
          setTask(result);
          setLoading(false);

          // Stop polling if task is complete
          if (['succeeded', 'failed', 'cancelled'].includes(result.status)) {
            if (intervalId) {
              clearInterval(intervalId);
              intervalId = null;
            }
          }
        }
      } catch (err) {
        if (mounted) {
          const message = err instanceof Error ? err.message : 'Failed to fetch task';
          setError(message);
          setLoading(false);
        }
      }
    };

    fetchTask();

    // Poll for updates if task is pending or processing
    intervalId = window.setInterval(() => {
      if (task && ['pending', 'processing'].includes(task.status)) {
        fetchTask();
      }
    }, pollInterval);

    return () => {
      mounted = false;
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [taskId, pollInterval, task?.status]);

  return { task, loading, error };
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.getSettings();
      setSettings(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch settings';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const updateSettings = useCallback(async (updates: Partial<Settings>) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.updateSettings(updates);
      setSettings(result);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update settings';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { settings, loading, error, updateSettings, refresh: fetchSettings };
}

export function useContinuousGenerate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskResponse[]>([]);

  const generate = useCallback(async (request: ContinuousRequest) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.continuousGenerate(request);
      setTasks(result);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Continuous generation failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { generate, loading, error, tasks };
}

export function useConcatVideos() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [task, setTask] = useState<TaskResponse | null>(null);

  const concat = useCallback(async (request: ConcatRequest) => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.concatVideos(request);
      setTask(result);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Concatenation failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { concat, loading, error, task };
}

export function useExport() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportTasks = useCallback(async (taskIds: string[]) => {
    setLoading(true);
    setError(null);
    try {
      const blob = await api.exportTasks(taskIds);

      // Download the file
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `seedance-export-${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { exportTasks, loading, error };
}
