import React from 'react';
import { Video, Loader2, Clock, CheckCircle2, XCircle, AlertCircle, Layers, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface TaskItemProps {
  id: string;
  title: string;
  time: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';
  thumbnail?: string;
  selected?: boolean;
  batchSize?: number;
  onClick?: () => void;
  onDelete?: (id: string) => void;
}

export function TaskItem({
  id,
  title,
  time,
  status,
  thumbnail,
  selected = false,
  batchSize,
  onClick,
  onDelete
}: TaskItemProps) {
  const statusConfig = {
    pending: {
      label: '等待中',
      className: 'text-yellow-400 bg-yellow-500/10',
      icon: Clock
    },
    processing: {
      label: '生成中',
      className: 'text-blue-400 bg-blue-500/10',
      icon: Loader2
    },
    succeeded: {
      label: '完成',
      className: 'text-green-400 bg-green-500/10',
      icon: CheckCircle2
    },
    failed: {
      label: '失败',
      className: 'text-red-400 bg-red-500/10',
      icon: XCircle
    },
    cancelled: {
      label: '已取消',
      className: 'text-gray-400 bg-gray-500/10',
      icon: AlertCircle
    }
  };

  const config = statusConfig[status];
  const StatusIcon = config.icon;

  return (
    <div
      onClick={onClick}
      className={cn(
        "group px-4 py-3 rounded-lg transition-all cursor-pointer flex items-center gap-3",
        selected
          ? "bg-white/10 border border-white/10"
          : "hover:bg-white/5 border border-transparent"
      )}
    >
      {/* Thumbnail */}
      <div className="relative w-16 h-10 rounded overflow-hidden bg-white/5 flex-shrink-0">
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Video className="w-4 h-4 text-white/30" />
          </div>
        )}
        {status === 'processing' && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-medium truncate group-hover:text-white transition-colors">
          {title}
        </h4>
        <div className="flex items-center gap-2 mt-0.5">
          <p className="text-[10px] text-white/40">{time}</p>
          {batchSize && batchSize > 1 && (
            <Badge
              variant="outline"
              className="text-[8px] px-1.5 py-0 h-3.5 border-0 bg-blue-500/10 text-blue-400"
            >
              <Layers className="w-2.5 h-2.5 mr-0.5" />
              {batchSize}条
            </Badge>
          )}
          <Badge
            variant="outline"
            className={cn("text-[8px] px-1.5 py-0 h-3.5 border-0", config.className)}
          >
            <StatusIcon className={cn(
              "w-2.5 h-2.5 mr-0.5",
              status === 'processing' && "animate-spin"
            )} />
            {config.label}
          </Badge>
        </div>
      </div>

      {/* Delete button */}
      {onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(id);
          }}
          className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-red-500/20 text-white/40 hover:text-red-400 transition-all flex-shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
