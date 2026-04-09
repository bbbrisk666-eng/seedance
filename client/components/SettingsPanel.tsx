import React, { useState, useEffect } from 'react';
import { FolderOpen, Key, Check, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { api, Settings } from '@/src/lib/api';
import { cn } from '@/lib/utils';

interface SettingsPanelProps {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function SettingsPanel({ trigger, open: controlledOpen, onOpenChange }: SettingsPanelProps) {
  const [settings, setSettings] = useState<Settings>({
    outputDir: '~/Videos/Seedance',
    apiKey: '',
    modelId: '',
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{ valid: boolean; error?: string } | null>(null);
  const [internalOpen, setInternalOpen] = useState(false);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const handleOpenChange = isControlled ? onOpenChange! : setInternalOpen;

  // Load settings when panel opens
  useEffect(() => {
    if (isOpen) {
      loadSettings();
    }
  }, [isOpen]);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      setSettings({
        outputDir: data.outputDir || '~/Videos/Seedance',
        apiKey: data.apiKey || '',
        modelId: data.modelId || '',
      });
    } catch (error) {
      console.error('Failed to load settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings(settings);
      handleOpenChange(false);
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleSelectDirectory = async () => {
    try {
      // Try Tauri dialog first
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        directory: true,
        multiple: false,
        title: '选择输出目录',
      });
      if (selected && typeof selected === 'string') {
        setSettings({ ...settings, outputDir: selected });
      }
    } catch {
      // Fallback: prompt for manual input
      const dir = prompt('输入输出目录路径:', settings.outputDir);
      if (dir) {
        setSettings({ ...settings, outputDir: dir });
      }
    }
  };

  const handleValidateApiKey = async () => {
    if (!settings.apiKey) return;
    setValidating(true);
    setValidationResult(null);
    try {
      const response = await fetch('/api/settings/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: settings.apiKey,
          model_endpoint_id: settings.modelId,
        }),
      });
      const result = await response.json();
      setValidationResult(result);
    } catch (error) {
      setValidationResult({ valid: false, error: '验证失败，请检查后端服务' });
    } finally {
      setValidating(false);
    }
  };

  const defaultTrigger = (
    <Button variant="ghost" size="icon" className="text-white/60 hover:text-white">
      <Key className="w-4 h-4" />
    </Button>
  );

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {trigger || defaultTrigger}
      </SheetTrigger>
      <SheetContent side="right" className="w-[400px] sm:w-[500px] bg-[#1a1c21]">
        <SheetHeader>
          <SheetTitle>设置</SheetTitle>
          <SheetDescription>
            配置 API 密钥、输出目录和默认参数
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-white/40" />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* API Configuration */}
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-white/80 flex items-center gap-2">
                <Key className="w-4 h-4" />
                API 配置
              </h3>

              <div className="space-y-2">
                <Label htmlFor="apiKey" className="text-xs text-white/60">API Key</Label>
                <div className="flex gap-2">
                  <Input
                    id="apiKey"
                    type="password"
                    placeholder="输入火山引擎 API Key"
                    value={settings.apiKey}
                    onChange={(e) => {
                      setSettings({ ...settings, apiKey: e.target.value });
                      setValidationResult(null);
                    }}
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleValidateApiKey}
                    disabled={validating || !settings.apiKey}
                    className="border-white/10 text-white/60 hover:text-white shrink-0"
                  >
                    {validating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      '验证'
                    )}
                  </Button>
                </div>
                {validationResult && (
                  <div className={cn(
                    "flex items-center gap-2 text-xs",
                    validationResult.valid ? "text-green-400" : "text-red-400"
                  )}>
                    {validationResult.valid ? (
                      <><Check className="w-3 h-3" /> API Key 有效</>
                    ) : (
                      <><AlertCircle className="w-3 h-3" /> {validationResult.error || 'API Key 无效'}</>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="modelId" className="text-xs text-white/60">模型接入点 ID</Label>
                <Input
                  id="modelId"
                  placeholder="ep-xxxxxxxxxxxxxxxx"
                  value={settings.modelId}
                  onChange={(e) => setSettings({ ...settings, modelId: e.target.value })}
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                />
                <p className="text-[10px] text-white/40">
                  在火山引擎方舟大模型平台创建模型接入点后获取
                </p>
              </div>
            </div>

            <Separator className="bg-white/10" />

            {/* Output Directory */}
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-white/80 flex items-center gap-2">
                <FolderOpen className="w-4 h-4" />
                输出设置
              </h3>

              <div className="space-y-2">
                <Label htmlFor="outputDir" className="text-xs text-white/60">输出目录</Label>
                <div className="flex gap-2">
                  <Input
                    id="outputDir"
                    value={settings.outputDir}
                    onChange={(e) => setSettings({ ...settings, outputDir: e.target.value })}
                    className="bg-white/5 border-white/10 text-white"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleSelectDirectory}
                    className="border-white/10 text-white/60 hover:text-white shrink-0"
                  >
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-8 flex justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() => handleOpenChange(false)}
            className="text-white/60 hover:text-white"
          >
            取消
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-white text-black hover:bg-white/90"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : null}
            保存
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
