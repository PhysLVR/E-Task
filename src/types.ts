export type Lang = 'fa' | 'en';
export type CalendarType = 'jalali' | 'gregorian';
export type ThemePresetId = 'paper' | 'neumorph' | 'glass' | 'minimal';
export type ThemeMode = 'light' | 'dark';
export type AccentId = 'emerald' | 'indigo' | 'terracotta' | 'rose' | 'amber';
export type ViewId = 'today' | 'tasks' | 'week' | 'graph' | 'month' | 'skills' | 'focus' | 'analytics';
export type TaskStatus = 'open' | 'done';
export type Priority = 1 | 2 | 3;
export type RepeatRule = 'none' | 'daily' | 'weekly' | 'monthly' | 'weekdays' | 'custom';
export type AiProvider = 'none' | 'openai' | 'gemini';
export type Density = 'comfortable' | 'compact';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Folder {
  id: string;
  name: string;
  color: string;
  order: number;
  updatedAt?: string;
}

export interface Task {
  id: string;
  title: string;
  notes?: string;
  energy: 1 | 2 | 3 | 4 | 5;
  priority: Priority;
  estimate: number;
  dueDate: string | null; // Gregorian ISO YYYY-MM-DD (canonical storage)
  startHour?: number | null;
  repeat: RepeatRule;
  repeatDays?: number[]; // 0 = Sun .. 6 = Sat (used when repeat === 'custom')
  repeatIntervalDays?: number; // used when repeat === 'custom' without repeatDays
  status: TaskStatus;
  completedOn: string | null; // YYYY-MM-DD
  skillId: string | null;
  folderId: string | null;
  dependsOn: string[]; // IDs of prerequisite tasks
  subtasks?: Subtask[];
  tags?: string[];
  order: number;
  postponedCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface Skill {
  id: string;
  name: string;
  parentId: string | null;
  xp: number;
  color: string;
  description?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface FocusSession {
  id: string;
  minutes: number;
  kind: 'focus' | 'shortBreak' | 'longBreak';
  taskId: string | null;
  skillId: string | null;
  date: string; // YYYY-MM-DD
  completedAt: string;
}

export interface DayLog {
  date: string; // YYYY-MM-DD
  battery: 1 | 2 | 3 | 4 | 5;
  note?: string;
  updatedAt?: string;
}

export interface AiPlanResult {
  date: string;
  summary: string;
  order: { id: string; reason?: string }[];
  tips: string[];
  source: 'ai' | 'local';
}

export interface Settings {
  lang: Lang;
  calendar: CalendarType;
  preset: ThemePresetId;
  mode: ThemeMode;
  accent: AccentId;
  density: Density;
  reduceMotion: boolean;
  defaultBattery: 1 | 2 | 3 | 4 | 5;
  startHour: number;
  breakEvery: number;
  breakLength: number;
  focusShortBreakMin: number;
  focusLongBreakMin: number;
  autoSwitchBreak: boolean;
  soundEnabled?: boolean;
  notificationsEnabled?: boolean;
  lastBackupAt?: string | null;
  driveClientId?: string;
  driveAutoSync?: boolean;
  driveLastSyncAt?: string | null;
  dailyGoalTasks: number;
  aiProvider: AiProvider;
  aiBaseUrl: string;
  aiModel: string;
  aiApiKey: string;
}

export interface DeletedIdsMap {
  tasks?: Record<string, string>;
  folders?: Record<string, string>;
  skills?: Record<string, string>;
}

export interface AppState {
  version: number;
  folders: Folder[];
  tasks: Task[];
  skills: Skill[];
  sessions: FocusSession[];
  dayLogs: Record<string, DayLog>;
  settings: Settings;
  lastAiPlan: AiPlanResult | null;
  deletedIds?: DeletedIdsMap;
  updatedAt?: string;
}

export interface BackupEnvelope {
  signature: 'etask-backup-v2';
  exportedAt: string;
  state: AppState;
}
