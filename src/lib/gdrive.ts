import type { AppState } from '../types';
import { mergeStates } from './store';

const SYNC_FILE = 'etask-cloud-sync.json';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

interface TokenState {
  accessToken: string;
  expiresAt: number;
}

let tokenState: TokenState | null = null;
let gisPromise: Promise<void> | null = null;

/** Reads an optional build-time OAuth 2.0 Web Client ID (e.g. from `.env`). */
export function getDefaultDriveClientId(): string {
  const envId = (import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  return envId.trim();
}

export function resolveDriveClientId(userClientId?: string): string {
  return userClientId?.trim() || getDefaultDriveClientId();
}

function loadGis(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisPromise = null;
      s.remove();
      reject(new Error('Failed to load Google Identity Services'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

export function isDriveSignedIn(): boolean {
  return Boolean(tokenState && Date.now() < tokenState.expiresAt - 60_000);
}

export function signOutDrive(): void {
  tokenState = null;
}

export async function signInDrive(clientId: string): Promise<string> {
  const resolved = resolveDriveClientId(clientId);
  if (!resolved) {
    throw new Error('Missing Google OAuth Client ID');
  }
  await loadGis();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: resolved,
      scope: SCOPE,
      callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => {
        if (resp.error || !resp.access_token) {
          finish(() => reject(new Error(resp.error || 'OAuth failed')));
          return;
        }
        tokenState = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in ?? 3600) * 1000,
        };
        finish(() => resolve(resp.access_token!));
      },
      error_callback: (err: { type?: string; message?: string }) => {
        const msg =
          err?.type === 'popup_closed'
            ? 'Popup closed before sign-in finished'
            : err?.type === 'popup_failed_to_open'
              ? 'Popup was blocked by the browser'
              : err?.message || err?.type || 'OAuth error';
        finish(() => reject(new Error(msg)));
      },
    });
    client.requestAccessToken({ prompt: isDriveSignedIn() ? '' : 'select_account' });
  });
}

async function getToken(clientId: string): Promise<string> {
  if (isDriveSignedIn() && tokenState) return tokenState.accessToken;
  return signInDrive(clientId);
}

async function findSyncFileId(token: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${SYNC_FILE}' and trashed=false`);
  const res = await fetch(`${DRIVE_FILES}?spaces=appDataFolder&q=${q}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Drive list failed');
  const data = await res.json();
  return data.files?.[0]?.id ?? null;
}

export async function syncWithDrive(clientId: string, localState: AppState): Promise<AppState> {
  const token = await getToken(clientId);
  const fileId = await findSyncFileId(token);

  let merged = localState;
  if (fileId) {
    const dl = await fetch(`${DRIVE_FILES}/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (dl.ok) {
      const remote = (await dl.json()) as AppState;
      merged = mergeStates(localState, remote);
    }
  }

  const now = new Date().toISOString();
  const payload: AppState = {
    ...merged,
    updatedAt: now,
    settings: { ...merged.settings, driveLastSyncAt: now },
  };

  const metadata = fileId ? { name: SYNC_FILE } : { name: SYNC_FILE, parents: ['appDataFolder'] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([JSON.stringify(payload)], { type: 'application/json' }));

  const url = fileId
    ? `${DRIVE_UPLOAD}/${fileId}?uploadType=multipart`
    : `${DRIVE_UPLOAD}?uploadType=multipart`;
  const up = await fetch(url, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!up.ok) throw new Error('Drive upload failed');

  return payload;
}
