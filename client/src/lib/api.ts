import { toFrontendMode } from './modeMapping';

const API_BASE = 'http://127.0.0.1:8000/api';

export interface GenerateRequest {
  mode: string;
  prompt: string;
  imageUrls?: string[];
  videoUrls?: string[];
  audioUrls?: string[];
  ratio?: '16:9' | '9:16' | '1:1' | 'adaptive';
  resolution?: '720p' | '1080p' | '2k';
  duration?: number;
  frames?: number;
  generateAudio?: boolean;
  cameraFixed?: boolean;
  watermark?: boolean;
  seed?: number;
  count?: number;
}

export interface TaskResponse {
  id: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';
  mode: string;
  prompt: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
  params?: Record<string, unknown>;
  batchId?: string;  // Group ID for batch tasks
}

export interface Settings {
  outputDir: string;
  apiKey?: string;
  modelId?: string;
}

export interface ContinuousRequest {
  prompts: string[];
  initialImageUrl?: string;
  ratio?: '16:9' | '9:16' | '1:1' | 'adaptive';
  resolution?: '720p' | '1080p' | '2k';
  generateAudio?: boolean;
}

export interface ConcatRequest {
  taskIds: string[];
  outputName?: string;
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE) {
    this.baseUrl = baseUrl;
  }

  async generate(request: GenerateRequest): Promise<TaskResponse> {
    // Convert camelCase to snake_case for backend
    const payload: Record<string, unknown> = {
      mode: request.mode,
      prompt: request.prompt,
    };
    if (request.imageUrls !== undefined) payload.image_urls = request.imageUrls;
    if (request.videoUrls !== undefined) payload.video_urls = request.videoUrls;
    if (request.audioUrls !== undefined) payload.audio_urls = request.audioUrls;
    if (request.ratio !== undefined) payload.ratio = request.ratio;
    if (request.resolution !== undefined) payload.resolution = request.resolution;
    if (request.duration !== undefined) payload.duration = request.duration;
    if (request.frames !== undefined) payload.frames = request.frames;
    if (request.generateAudio !== undefined) payload.generate_audio = request.generateAudio;
    if (request.cameraFixed !== undefined) payload.camera_fixed = request.cameraFixed;
    if (request.watermark !== undefined) payload.watermark = request.watermark;
    if (request.seed !== undefined) payload.seed = request.seed;
    if (request.count !== undefined) payload.count = request.count;

    const response = await fetch(`${this.baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Generation failed');
    }

    const data = await response.json();
    // Backend returns { task_ids: [...] } for batch generation
    const taskIds = data.task_ids || [data.id];

    // Return the first task, but also include all task IDs
    const firstTask = await this.getTask(taskIds[0]);
    return { ...firstTask, allTaskIds: taskIds } as TaskResponse & { allTaskIds: string[] };
  }

  async getTask(taskId: string): Promise<TaskResponse> {
    const response = await fetch(`${this.baseUrl}/tasks/${taskId}`);

    if (!response.ok) {
      throw new Error('Task not found');
    }

    const task = await response.json();
    return this.transformTask(task);
  }

  async getTasks(status?: string): Promise<TaskResponse[]> {
    const url = status
      ? `${this.baseUrl}/tasks?status=${status}`
      : `${this.baseUrl}/tasks`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error('Failed to fetch tasks');
    }

    const tasks = await response.json();
    return tasks.map((t: Record<string, unknown>) => this.transformTask(t));
  }

  async cancelTask(taskId: string): Promise<TaskResponse> {
    const response = await fetch(`${this.baseUrl}/tasks/${taskId}/cancel`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error('Failed to cancel task');
    }

    const task = await response.json();
    return this.transformTask(task);
  }

  async deleteTask(taskId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/tasks/${taskId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error('Failed to delete task');
    }
  }

  async getSettings(): Promise<Settings> {
    const response = await fetch(`${this.baseUrl}/settings`);

    if (!response.ok) {
      throw new Error('Failed to fetch settings');
    }

    const data = await response.json();
    // Convert snake_case to camelCase for frontend
    return {
      outputDir: data.output_directory || '~/Videos/Seedance',
      apiKey: data.api_key || '',
      modelId: data.model_endpoint_id || '',
    };
  }

  async updateSettings(settings: Partial<Settings>): Promise<Settings> {
    // Convert camelCase to snake_case for backend
    const payload: Record<string, unknown> = {};
    if (settings.outputDir !== undefined) payload.output_directory = settings.outputDir;
    if (settings.apiKey !== undefined) payload.api_key = settings.apiKey;
    if (settings.modelId !== undefined) payload.model_endpoint_id = settings.modelId;

    const response = await fetch(`${this.baseUrl}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error('Failed to update settings');
    }

    const data = await response.json();
    // Convert snake_case response back to camelCase
    return {
      outputDir: data.output_directory || '~/Videos/Seedance',
      apiKey: data.api_key || '',
      modelId: data.model_endpoint_id || '',
    };
  }

  async continuousGenerate(request: ContinuousRequest): Promise<TaskResponse[]> {
    const response = await fetch(`${this.baseUrl}/continuous`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Continuous generation failed');
    }

    const tasks = await response.json();
    return tasks.map((t: Record<string, unknown>) => this.transformTask(t));
  }

  async concatVideos(request: ConcatRequest): Promise<TaskResponse> {
    const response = await fetch(`${this.baseUrl}/concat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Concatenation failed');
    }

    const task = await response.json();
    return this.transformTask(task);
  }

  getVideoUrl(taskId: string): string {
    return `${this.baseUrl}/video/${taskId}`;
  }

  getThumbnailUrl(taskId: string): string {
    return `${this.baseUrl}/thumbnail/${taskId}`;
  }

  async archiveTasks(taskIds: string[]): Promise<void> {
    const response = await fetch(`${this.baseUrl}/tasks/archive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds }),
    });

    if (!response.ok) {
      throw new Error('Failed to archive tasks');
    }
  }

  async exportTasks(taskIds: string[]): Promise<Blob> {
    const response = await fetch(`${this.baseUrl}/tasks/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds }),
    });

    if (!response.ok) {
      throw new Error('Failed to export tasks');
    }

    return response.blob();
  }

  async downloadVideo(taskId: string): Promise<{ success: boolean; path: string }> {
    const response = await fetch(`${this.baseUrl}/tasks/${taskId}/download`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error('Failed to download video');
    }

    return response.json();
  }

  private transformTask(task: Record<string, unknown>): TaskResponse {
    return {
      id: (task.task_id || task.id) as string,
      status: task.status as TaskResponse['status'],
      mode: toFrontendMode(task.mode as string),
      prompt: task.prompt as string,
      videoUrl: (task.video_url || task.videoUrl) as string | undefined,
      thumbnailUrl: (task.thumbnail_path || task.thumbnailUrl) as string | undefined,
      error: task.error as string | undefined,
      createdAt: (task.created_at || task.createdAt) as string,
      completedAt: (task.completed_at || task.completedAt) as string | undefined,
      params: task.settings as Record<string, unknown> | undefined,
      batchId: task.batch_id as string | undefined,
    };
  }
}

export const api = new ApiClient();
export default api;
