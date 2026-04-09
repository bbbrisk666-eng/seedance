import React, { useState, useCallback } from 'react';
import { RefreshCw, Filter, Archive, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import { TaskItem } from '@/components/TaskItem';
import { cn } from '@/lib/utils';

interface Task {
  id: string;
  title: string;
  time: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';
  thumbnail?: string;
  batchId?: string;
  batchSize?: number;
}

interface HistoryListProps {
  tasks: Task[];
  loading?: boolean;
  selectedId?: string | null;
  onSelectTask?: (id: string) => void;
  onRefresh?: () => void;
  onCancelTask?: (id: string) => void;
  onDeleteTask?: (id: string) => void;
  onArchiveTasks?: (ids: string[]) => void;
  className?: string;
}

export function HistoryList({
  tasks,
  loading = false,
  selectedId,
  onSelectTask,
  onRefresh,
  onCancelTask,
  onDeleteTask,
  onArchiveTasks,
  className
}: HistoryListProps) {
  const [filter, setFilter] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filter tasks by status
  const filteredTasks = filter
    ? tasks.filter(t => t.status === filter)
    : tasks;

  // Toggle task selection for batch operations
  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Batch delete
  const handleBatchDelete = useCallback(() => {
    if (selectedIds.size === 0) return;
    selectedIds.forEach(id => onDeleteTask?.(id));
    setSelectedIds(new Set());
  }, [selectedIds, onDeleteTask]);

  // Batch archive
  const handleBatchArchive = useCallback(() => {
    if (selectedIds.size === 0) return;
    onArchiveTasks?.(Array.from(selectedIds));
    setSelectedIds(new Set());
  }, [selectedIds, onArchiveTasks]);

  // Status counts
  const statusCounts = tasks.reduce((acc, task) => {
    acc[task.status] = (acc[task.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className={cn("flex flex-col h-full min-h-0 overflow-hidden", className)}>
      {/* Header */}
      <div className="px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-white/5 flex-shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-white/60">历史任务</span>
          <span className="text-xs text-white/40">({filteredTasks.length})</span>
        </div>

        <div className="flex items-center gap-1">
          {/* Filter Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  "text-xs gap-1",
                  filter ? "text-white" : "text-white/40 hover:text-white"
                )}
              >
                <Filter className="w-3 h-3" />
                {filter ? (
                  filter === 'succeeded' ? '已完成' :
                  filter === 'processing' ? '生成中' :
                  filter === 'pending' ? '等待中' :
                  filter === 'failed' ? '失败' : '已取消'
                ) : '筛选'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-[#1a1c21] border-white/10 text-white w-32">
              <DropdownMenuItem
                onClick={() => setFilter(null)}
                className={cn("text-xs", !filter && "bg-white/10")}
              >
                全部 ({tasks.length})
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuItem
                onClick={() => setFilter('succeeded')}
                className={cn("text-xs", filter === 'succeeded' && "bg-white/10")}
              >
                已完成 ({statusCounts.succeeded || 0})
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setFilter('processing')}
                className={cn("text-xs", filter === 'processing' && "bg-white/10")}
              >
                生成中 ({statusCounts.processing || 0})
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setFilter('pending')}
                className={cn("text-xs", filter === 'pending' && "bg-white/10")}
              >
                等待中 ({statusCounts.pending || 0})
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setFilter('failed')}
                className={cn("text-xs", filter === 'failed' && "bg-white/10")}
              >
                失败 ({statusCounts.failed || 0})
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Batch Actions */}
          {selectedIds.size > 0 && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBatchArchive}
                className="text-xs text-white/40 hover:text-white gap-1"
              >
                <Archive className="w-3 h-3" />
                归档 ({selectedIds.size})
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBatchDelete}
                className="text-xs text-red-400/60 hover:text-red-400 gap-1"
              >
                <Trash2 className="w-3 h-3" />
                删除
              </Button>
            </>
          )}

          {/* Refresh */}
          <Button
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="text-xs text-white/40 hover:text-white gap-1"
          >
            <RefreshCw className={cn("w-3 h-3", loading && "animate-spin")} />
            刷新
          </Button>
        </div>
      </div>

      {/* Task List */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 scrollbar-thin">
        <style>{`
          .scrollbar-thin::-webkit-scrollbar {
            width: 6px;
          }
          .scrollbar-thin::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.05);
            border-radius: 3px;
          }
          .scrollbar-thin::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.2);
            border-radius: 3px;
          }
          .scrollbar-thin::-webkit-scrollbar-thumb:hover {
            background: rgba(255, 255, 255, 0.4);
          }
        `}</style>
        <div className="px-2 py-2 space-y-1">
          {loading && tasks.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-white/40" />
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="text-center py-12 text-white/40">
              <p className="text-sm">暂无历史任务</p>
              <p className="text-xs mt-1">创建新任务开始生成视频</p>
            </div>
          ) : (
            filteredTasks.map((task, index) => {
              // Check if this is the first task of a batch
              const prevTask = filteredTasks[index - 1];
              const isFirstOfBatch = task.batchId && task.batchSize && task.batchSize > 1 && prevTask?.batchId !== task.batchId;

              return (
                <div key={task.id}>
                  {/* Batch header */}
                  {isFirstOfBatch && (
                    <div className="flex items-center gap-2 px-3 py-1 mb-1 text-xs text-blue-400">
                      <div className="w-2 h-2 rounded-full bg-blue-400" />
                      <span>批量生成 ({task.batchSize} 条)</span>
                    </div>
                  )}
                  <TaskItem
                    id={task.id}
                    title={task.title}
                    time={task.time}
                    status={task.status}
                    thumbnail={task.thumbnail}
                    selected={selectedId === task.id || selectedIds.has(task.id)}
                    batchSize={task.batchSize}
                    onDelete={onDeleteTask}
                    onClick={() => {
                      if (selectedIds.size > 0) {
                        toggleSelect(task.id);
                      } else {
                        onSelectTask?.(task.id);
                      }
                    }}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
