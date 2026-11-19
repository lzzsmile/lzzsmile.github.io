export type CharacterId = string;
export type VoiceId = 'original' | 'bright' | 'deep' | 'toon' | 'robot' | 'monster';
export type SceneId = 'studio' | 'mint' | 'night';
export type GestureId = 'wave' | 'bounce' | 'nod';
export type Quality = '720p' | '1080p';
export interface FacePoint { x: number; y: number; z?: number }
export interface FaceFrame { points: FacePoint[]; yaw: number; pitch: number; roll: number; mouthOpen: number; eyeLeftOpen: number; eyeRightOpen: number; timestamp: number }
export interface FaceTuning { eyeScale: number; mouthScale: number; eyeSpread: number; mouthY: number; feather: number }
export interface SceneSettings { character: CharacterId; scene: SceneId; tuning: FaceTuning; followHead: boolean; zoom: number }
export interface VoiceSettings { preset: VoiceId; intensity: number; monitor: boolean; syncOffsetMs: number }
export interface RecordingInfo { character: string; voice: string; width: number; height: number; thumbnail?: string }
export interface ClipRecord { id: string; createdAt: number; updatedAt: number; title: string; character: string; voice: string; mimeType: string; width: number; height: number; durationMs: number; size: number; chunkCount: number; status: 'recording' | 'ready' | 'interrupted' | 'error'; thumbnail?: string; error?: string }
export interface RecordingProgress { elapsedMs: number; segmentElapsedMs: number; bytes: number; segment: number; state: 'recording' | 'paused' | 'saving' | 'idle' }
