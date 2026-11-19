import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterScene } from './engine/scene';
import { FaceTracker } from './engine/tracker';
import { FramePresenter } from './engine/presenter';
import { VoiceEngine, VOICE_PRESETS } from './engine/audio';
import { ClipRecorder } from './engine/recorder';
import { deleteClip, estimateStorage, extensionForMime, getClipBlob, listClips, recoverInterruptedClips } from './engine/storage';
import { runDiagnostics } from './engine/diagnostics';
import { importCharacterPack, loadCharacterPacks, deleteCharacterPack, type CharacterPack } from './engine/character-packs';
import { Icon } from './icons';
import type { CharacterId, ClipRecord, FaceTuning, Quality, RecordingProgress, SceneId, VoiceId } from './types';

const VERSION = '1.0.1';
const ROLE_LIST: { id: CharacterId; name: string; tag: string; color: string; symbol: string }[] = [
  { id: 'hamster', name: '西装仓鼠', tag: '一本正经的可爱', color: '#f1c08c', symbol: '🐹' },
  { id: 'cat', name: '奶油猫咪', tag: '今天也很松弛', color: '#e7c8aa', symbol: '🐱' },
  { id: 'robot', name: '复古机器人', tag: '有一点小聪明', color: '#afc6c5', symbol: '🤖' },
  { id: 'sprout', name: '小芽精灵', tag: '带着好心情出场', color: '#a5c8a4', symbol: '🌱' },
];
const SCENES: { id: SceneId; name: string; color: string }[] = [
  { id: 'studio', name: '奶油摄影棚', color: '#ead8c0' },
  { id: 'mint', name: '薄荷晴天', color: '#bfd8cb' },
  { id: 'night', name: '午夜蓝调', color: '#333e61' },
];
const DEFAULT_TUNING: FaceTuning = { eyeScale: 1, mouthScale: 1, eyeSpread: 1, mouthY: 0, feather: 0.3 };
interface Preferences {
  character: CharacterId; voice: VoiceId; scene: SceneId; intensity: number;
  quality: Quality; segment: 0 | 3 | 5 | 10; followHead: boolean; zoom: number;
  sync: number; tunings: Partial<Record<CharacterId, FaceTuning>>;
}
const DEFAULTS: Preferences = { character: 'hamster', voice: 'original', scene: 'studio', intensity: 0.7, quality: '720p', segment: 3, followHead: true, zoom: 1, sync: 0, tunings: {} };
function loadPreferences(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem('morph-preferences-v1') ?? '{}');
    return {
      ...DEFAULTS, ...p,
      character: ROLE_LIST.some(r => r.id === p.character) ? p.character : DEFAULTS.character,
      voice: Object.hasOwn(VOICE_PRESETS, p.voice) ? p.voice : 'original',
      scene: SCENES.some(s => s.id === p.scene) ? p.scene : 'studio',
      quality: p.quality === '1080p' ? '1080p' : '720p',
      segment: [0, 3, 5, 10].includes(p.segment) ? p.segment : 3,
      intensity: Math.max(0, Math.min(1, Number.isFinite(Number(p.intensity)) ? Number(p.intensity) : DEFAULTS.intensity)),
      zoom: Math.max(0.8, Math.min(1.3, Number(p.zoom) || 1)),
      sync: Math.max(-200, Math.min(200, Number(p.sync) || 0)),
      tunings: p.tunings && typeof p.tunings === 'object' ? p.tunings : {},
    };
  } catch { return { ...DEFAULTS }; }
}
const formatTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return (seconds >= 3600 ? String(Math.floor(seconds / 3600)) + ':' : '') + String(Math.floor(seconds / 60) % 60).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
};
const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? Math.round(bytes / 1024) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);
function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return '相机或麦克风未获授权。请在 Safari 的网站设置中允许访问，再试一次。';
  if (name === 'NotFoundError') return '没有找到相机或麦克风，请在有摄像头的设备上打开。';
  if (name === 'NotReadableError') return '相机正被其他应用占用，请关闭其他相机应用后重试。';
  return messageOf(error);
}

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const [view, setView] = useState<'studio' | 'clips'>('studio');
  const [panel, setPanel] = useState<'role' | 'voice' | 'scene'>('role');
  const [status, setStatus] = useState<'off' | 'loading' | 'ready'>('off');
  const [rendererReady, setRendererReady] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [hasFace, setHasFace] = useState(false);
  const [recording, setRecording] = useState(false);
  const [startingRecording, setStartingRecording] = useState(false);
  const [cameraClosing, setCameraClosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState<RecordingProgress | null>(null);
  const [clips, setClips] = useState<ClipRecord[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [customPacks, setCustomPacks] = useState<CharacterPack[]>([]);
  const [roleBusy, setRoleBusy] = useState(false);
  const [deleteRole, setDeleteRole] = useState<CharacterPack | null>(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'settings' | 'tuning' | 'help' | null>(null);
  const [selectedClip, setSelectedClip] = useState<ClipRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClipRecord | null>(null);
  const [clipURL, setClipURL] = useState('');
  const [clipBusy, setClipBusy] = useState(false);
  const [recordingClips, setRecordingClips] = useState<ClipRecord[]>([]);
  const [clipError, setClipError] = useState('');
  const [clipExportMessage, setClipExportMessage] = useState('');
  const [clipSharing, setClipSharing] = useState(false);
  const [sampleURL, setSampleURL] = useState('');
  const [sampling, setSampling] = useState(false);
  const [sampleSeconds, setSampleSeconds] = useState(0);
  const [monitor, setMonitor] = useState(false);
  const [stats, setStats] = useState({ fps: 0, inference: 0, level: 0 });
  const [storage, setStorage] = useState({ usage: 0, quota: 0 });
  const [diagnosticRunning, setDiagnosticRunning] = useState(false);
  const [diagnosticLines, setDiagnosticLines] = useState<string[]>([]);
  const [offline, setOffline] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [updateReady, setUpdateReady] = useState(false);
  const outputRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sceneRef = useRef<CharacterScene | null>(null);
  const presenterRef = useRef<FramePresenter | null>(null);
  const trackerRef = useRef<FaceTracker | null>(null);
  const audioRef = useRef<VoiceEngine | null>(null);
  const inputRef = useRef<MediaStream | null>(null);
  const processedRef = useRef<MediaStream | null>(null);
  const captureRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<ClipRecorder | null>(null);
  const sampleRecorder = useRef<MediaRecorder | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement>(null);
  const generation = useRef(0);
  const cameraOpening = useRef<number | null>(null);
  const recordGeneration = useRef(0);
  const recordStarting = useRef<number | null>(null);
  const sampleGeneration = useRef(0);
  const sampleStarting = useRef<number | null>(null);
  const cameraStopPromise = useRef<Promise<void> | null>(null);
  const recordStopPromise = useRef<Promise<void> | null>(null);
  const sessionClips = useRef<ClipRecord[]>([]);
  const diagnosticRunningRef = useRef(false);
  const clipGeneration = useRef(0);
  const preparedClip = useRef<{ id: string; file: File } | null>(null);
  const shareInFlight = useRef(false);
  const liveRef = useRef(false);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const cameraStopRef = useRef<() => Promise<void>>(async () => {});
  const swRef = useRef<ServiceWorkerRegistration | null>(null);
  const sampleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roleFileRef = useRef<HTMLInputElement>(null);
  const roleBusyRef = useRef(false);
  const coverURLs = useRef<Record<string, string>>({});
  const roles = [...ROLE_LIST, ...customPacks.map(pack => ({ id: pack.id, name: pack.config.name, tag: pack.config.subtitle || '我的自定义角色', color: '#b7c7c0', symbol: '✦' }))];
  const locked = recording || startingRecording || saving || sampling || cameraClosing || roleBusy || diagnosticRunning || status === 'loading';
  const role = roles.find(r => r.id === prefs.character) ?? ROLE_LIST[0];
  const tuning = { ...DEFAULT_TUNING, ...prefs.tunings[prefs.character] };

  const notify = useCallback((text: string) => setToast(text), []);
  const refreshClips = useCallback(async () => {
    try { setClips(await listClips()); setStorage(await estimateStorage()); }
    catch (e) { setError('本地作品暂时不可用：' + messageOf(e)); }
  }, []);
  const releaseWake = useCallback(() => {
    const wake = wakeRef.current; wakeRef.current = null;
    void wake?.release().catch(() => {});
  }, []);
  const acquireWake = async (recordToken: number, cameraToken: number) => {
    const current = () => recordGeneration.current === recordToken && generation.current === cameraToken && Boolean(recorderRef.current?.busy);
    try {
      if (!('wakeLock' in navigator)) return;
      const wake = await navigator.wakeLock.request('screen');
      if (!current()) { await wake.release(); return; }
      releaseWake(); wakeRef.current = wake;
    } catch { if (current()) notify('无法保持屏幕常亮，请留在拍摄页面并检查自动锁屏设置。'); }
  };
  function patch(change: Partial<Preferences>) { setPrefs(p => ({ ...p, ...change })); }
  function patchTuning(change: Partial<FaceTuning>) {
    setPrefs(p => ({ ...p, tunings: { ...p.tunings, [p.character]: { ...DEFAULT_TUNING, ...p.tunings[p.character], ...change } } }));
  }

  function addPackCover(pack: CharacterPack) {
    if (!pack.cover) return;
    if (coverURLs.current[pack.id]) URL.revokeObjectURL(coverURLs.current[pack.id]);
    const url = URL.createObjectURL(pack.cover);
    coverURLs.current[pack.id] = url;
    setThumbs(previous => ({ ...previous, [pack.id]: url }));
  }
  async function applyCharacter(id: string, pack?: CharacterPack) {
    const scene = sceneRef.current;
    if (pack) {
      if (!scene) throw new Error('角色已保存在本机；当前浏览器无法显示 3D，请在支持 WebGL 的设备上打开。');
      await scene.registerCustomCharacter(pack);
    }
    const p = prefsRef.current;
    scene?.setSettings({ character: id, tuning: { ...DEFAULT_TUNING, ...p.tunings[id] } });
    patch({ character: id });
  }
  async function selectCharacter(id: string) {
    if (locked || roleBusyRef.current || prefsRef.current.character === id) return;
    roleBusyRef.current = true; setRoleBusy(true);
    try {
      const pack = customPacks.find(p => p.id === id);
      if (id.startsWith('custom:') && !pack) throw new Error('这个角色包尚未载入，请刷新后再试。');
      await applyCharacter(id, pack);
    } catch (e) { setError(messageOf(e)); }
    finally { roleBusyRef.current = false; setRoleBusy(false); }
  }
  async function importRole(file: File) {
    if (locked || roleBusyRef.current) return;
    roleBusyRef.current = true; setRoleBusy(true); setError('');
    try {
      const pack = await importCharacterPack(file);
      setCustomPacks(previous => [...previous, pack]); addPackCover(pack);
      await applyCharacter(pack.id, pack);
      notify('已导入「' + pack.config.name + '」，可以开始拍摄');
    } catch (e) { setError(messageOf(e)); }
    finally { roleBusyRef.current = false; setRoleBusy(false); if (roleFileRef.current) roleFileRef.current.value = ''; }
  }
  async function removeRole() {
    if (!deleteRole || locked || roleBusyRef.current) return;
    const target = deleteRole;
    roleBusyRef.current = true; setRoleBusy(true);
    try {
      await deleteCharacterPack(target.id);
      sceneRef.current?.unregisterCustomCharacter(target.id);
      if (prefsRef.current.character === target.id) patch({ character: 'hamster' });
      setCustomPacks(previous => previous.filter(pack => pack.id !== target.id));
      const url = coverURLs.current[target.id];
      if (url) { URL.revokeObjectURL(url); delete coverURLs.current[target.id]; }
      setThumbs(previous => { const next = { ...previous }; delete next[target.id]; return next; });
      setDeleteRole(null); notify('角色已从这台设备移除');
    } catch (e) { setError(messageOf(e)); }
    finally { roleBusyRef.current = false; setRoleBusy(false); }
  }

  useEffect(() => {
    let cancelled = false;
    void loadCharacterPacks().then(packs => {
      if (cancelled) return;
      setCustomPacks(packs); packs.forEach(addPackCover);
    }).catch(e => { if (!cancelled) setError('角色库读取失败：' + messageOf(e)); });
    return () => { cancelled = true; Object.values(coverURLs.current).forEach(url => URL.revokeObjectURL(url)); coverURLs.current = {}; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('morph-preferences-v1', JSON.stringify(prefs)); } catch { /* storage denied; recording storage has its own errors */ }
    sceneRef.current?.setSettings({ character: prefs.character, scene: prefs.scene, tuning: { ...DEFAULT_TUNING, ...prefs.tunings[prefs.character] }, followHead: prefs.followHead, zoom: prefs.zoom });
    const width = prefs.quality === '1080p' ? 1080 : 720;
    sceneRef.current?.resize(width, width * 16 / 9);
    audioRef.current?.setSettings({ preset: prefs.voice, intensity: prefs.intensity, monitor, syncOffsetMs: Math.max(0, prefs.sync) });
  }, [prefs, monitor]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(''), 5000); return () => clearTimeout(id); }, [toast]);
  useEffect(() => () => { if (sampleURL) URL.revokeObjectURL(sampleURL); }, [sampleURL]);
  useEffect(() => () => { if (clipURL) URL.revokeObjectURL(clipURL); }, [clipURL]);

  useEffect(() => {
    let cancelled = false;
    void recoverInterruptedClips().then(count => { if (count) notify('发现上次未完成的录制，可到作品中检查或清理。'); return refreshClips(); }).catch(e => setError(messageOf(e)));
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) { setOffline('unavailable'); return; }
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href, { scope: './' }).then(reg => {
      if (cancelled) return;
      swRef.current = reg;
      if (reg.active) setOffline('ready');
      if (reg.waiting) setUpdateReady(true);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') {
            if (navigator.serviceWorker.controller) setUpdateReady(true);
            else setOffline('ready');
          }
          if (worker.state === 'redundant' && !reg.active) setOffline('unavailable');
        });
      });
      void navigator.serviceWorker.ready.then(() => { if (!cancelled) setOffline('ready'); });
    }).catch(() => setOffline('unavailable'));
    return () => { cancelled = true; };
  }, [notify, refreshClips]);

  useEffect(() => {
    if (!outputRef.current) return;
    let animation = 0, lastRender = 0, lastUI = 0, frameCount = 0, lastFPS = performance.now();
    const source = document.createElement('canvas');
    const p = prefsRef.current;
    let scene: CharacterScene;
    try {
      scene = new CharacterScene(source, { character: p.character, scene: p.scene, tuning: { ...DEFAULT_TUNING, ...p.tunings[p.character] }, followHead: p.followHead, zoom: p.zoom });
      scene.resize(720, 1280); sceneRef.current = scene;
      const images: Record<string, string> = {};
      for (const r of ROLE_LIST) {
        scene.setSettings({ character: r.id, scene: 'studio' }); scene.render(performance.now());
        const thumb = document.createElement('canvas'); thumb.width = 180; thumb.height = 240;
        thumb.getContext('2d')!.drawImage(source, 0, 100, 720, 960, 0, 0, 180, 240);
        images[r.id] = thumb.toDataURL('image/webp', 0.85);
      }
      setThumbs(images);
      scene.setSettings({ character: p.character, scene: p.scene });
      const w = p.quality === '1080p' ? 1080 : 720; scene.resize(w, w * 16 / 9);
    } catch (e) { setError('3D 画面初始化失败，请使用支持 WebGL 的 Safari：' + messageOf(e)); return; }
    let presenter: FramePresenter;
    try { presenter = new FramePresenter(outputRef.current); presenterRef.current = presenter; setRendererReady(true); }
    catch (e) { scene.dispose(); sceneRef.current = null; setError('画面输出初始化失败：' + messageOf(e)); return; }
    const render = (now: number) => {
      animation = requestAnimationFrame(render);
      if (document.hidden || now - lastRender < 32) return;
      lastRender = now;
      if (liveRef.current && videoRef.current && trackerRef.current) {
        try {
          const face = trackerRef.current.detect(videoRef.current, now);
          if (face !== undefined) { scene.updateFace(face); setHasFace(Boolean(face)); }
        } catch (e) {
          trackerRef.current.dispose(); trackerRef.current = null; scene.updateFace(null);
          setError('人脸跟踪已停止，请重新开启相机：' + messageOf(e));
          void cameraStopRef.current();
        }
      }
      scene.render(now);
      presenter.present(source, now, Math.max(0, -prefsRef.current.sync));
      frameCount++;
      if (now - lastUI > 250) {
        const duration = now - lastFPS;
        setStats({ fps: Math.round(frameCount * 1000 / Math.max(duration, 1)), inference: Math.round(trackerRef.current?.inferenceMs ?? 0), level: audioRef.current?.getLevel() ?? 0 });
        lastUI = now;
        if (duration > 1500) { frameCount = 0; lastFPS = now; }
      }
    };
    animation = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(animation); scene.dispose(); presenter.clear(); sceneRef.current = null; presenterRef.current = null; };
  }, []);

  useEffect(() => {
    const recorder = new ClipRecorder({
      onProgress: value => {
        if (recorderRef.current !== recorder) return;
        setProgress(value); setPaused(value.state === 'paused');
        if (value.state === 'idle') {
          // The last chunk has finished writing. Errors must not unlock the UI earlier.
          setRecording(false); setSaving(false);
          const capture = captureRef.current; captureRef.current = null;
          capture?.getTracks().forEach(track => track.stop());
          releaseWake(); void refreshClips();
          const completed = sessionClips.current; sessionClips.current = [];
          if (completed.length) setRecordingClips(completed);
        } else {
          setRecording(true); setSaving(value.state === 'saving');
        }
      },
      onClipSaved: clip => {
        if (recorderRef.current !== recorder) return;
        if (clip.status === 'ready') sessionClips.current.push(clip);
        void refreshClips();
      },
      onError: e => {
        if (recorderRef.current !== recorder) return;
        setError('录制遇到问题：' + e.message);
        if (recorder.busy) setSaving(true);
      },
    });
    recorderRef.current = recorder;
    const onHidden = () => {
      if (document.hidden && (liveRef.current || inputRef.current || cameraOpening.current !== null)) {
        notify('已离开拍摄画面，相机已关闭。请检查作品中保存的片段。');
        void cameraStopRef.current();
      }
    };
    const beforeLeave = (event: BeforeUnloadEvent) => {
      if (recorderRef.current?.busy) { event.preventDefault(); event.returnValue = ''; }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('beforeunload', beforeLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHidden); window.removeEventListener('beforeunload', beforeLeave);
      clipGeneration.current++; preparedClip.current = null;
      void cameraStopRef.current();
      recorderRef.current = null;
    };
  }, [notify, refreshClips, releaseWake]);

  useEffect(() => {
    if (!recordingClips.length || selectedClip || locked) return;
    let shown = false;
    const showPrompt = () => {
      if (document.hidden || shown) return;
      shown = true;
      setModal(null);
      void openClip(recordingClips[0]);
    };
    showPrompt();
    document.addEventListener('visibilitychange', showPrompt);
    return () => document.removeEventListener('visibilitychange', showPrompt);
  }, [recordingClips, selectedClip, locked]);

  function stopRecording(): Promise<void> {
    if (recordStopPromise.current) return recordStopPromise.current;
    const recorder = recorderRef.current;
    if (!recorder?.busy && recordStarting.current === null) return Promise.resolve();
    recordGeneration.current++;
    const capture = captureRef.current;
    setSaving(true);
    const task = Promise.resolve().then(async () => {
      try {
        await recorder?.stop();
      } catch (e) { setError(messageOf(e)); }
      finally {
        if (captureRef.current === capture) captureRef.current = null;
        capture?.getTracks().forEach(track => track.stop());
        setRecording(false); setSaving(false); setPaused(false); releaseWake();
        if (recordStopPromise.current === task) recordStopPromise.current = null;
      }
    });
    recordStopPromise.current = task;
    return task;
  }

  function stopCamera(): Promise<void> {
    if (cameraStopPromise.current) return cameraStopPromise.current;
    const token = ++generation.current;
    recordGeneration.current++; sampleGeneration.current++;
    liveRef.current = false;
    setCameraClosing(true);
    // This shutdown owns only these resources, even if an older startup later resolves.
    const owned = {
      recorder: recorderRef.current, capture: captureRef.current, tracker: trackerRef.current,
      audio: audioRef.current, input: inputRef.current, processed: processedRef.current,
      video: videoRef.current, sample: sampleRecorder.current, timer: sampleTimer.current,
    };
    const task = Promise.resolve().then(async () => {
      try {
        if (owned.timer) clearTimeout(owned.timer);
        if (sampleTimer.current === owned.timer) sampleTimer.current = null;
        if (sampleRecorder.current === owned.sample) sampleRecorder.current = null;
        if (owned.sample && owned.sample.state !== 'inactive') {
          try { owned.sample.stop(); } catch { /* The browser may already be stopping it. */ }
        }
        sampleAudioRef.current?.pause(); setSampling(false);
        if (owned.recorder?.busy) { setSaving(true); await owned.recorder.stop(); }
      } catch (e) { setError(messageOf(e)); }
      finally {
        owned.capture?.getTracks().forEach(track => track.stop());
        if (captureRef.current === owned.capture) captureRef.current = null;
        try { owned.tracker?.dispose(); } catch { /* Finish cleaning up the other resources. */ }
        if (trackerRef.current === owned.tracker) trackerRef.current = null;
        try { owned.audio?.stop(); } catch { /* Still release the owned microphone tracks. */ }
        if (audioRef.current === owned.audio) audioRef.current = null;
        owned.input?.getTracks().forEach(track => track.stop());
        if (inputRef.current === owned.input) inputRef.current = null;
        if (processedRef.current === owned.processed) processedRef.current = null;
        if (owned.video && owned.video.srcObject === owned.input) { owned.video.pause(); owned.video.srcObject = null; }
        if (generation.current === token) {
          cameraOpening.current = null; recordStarting.current = null; sampleStarting.current = null;
          sceneRef.current?.setSource(null); sceneRef.current?.updateFace(null);
          setRecording(false); setStartingRecording(false); setSaving(false); setPaused(false);
          setHasFace(false); setStatus('off'); setMonitor(false);
        }
        releaseWake();
      }
      await refreshClips();
    }).finally(() => {
      if (cameraStopPromise.current === task) { cameraStopPromise.current = null; setCameraClosing(false); }
    });
    cameraStopPromise.current = task;
    return task;
  }
  cameraStopRef.current = stopCamera;

  async function startCamera() {
    if (roleBusyRef.current) return;
    if (status !== 'off' || cameraOpening.current !== null || cameraStopPromise.current || liveRef.current || diagnosticRunningRef.current) return;
    if (!sceneRef.current || !presenterRef.current) { setError('3D 画面未能准备好，无法开启拍摄。请使用支持 WebGL 的 Safari，或重新打开页面。'); return; }
    setError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { setError('请通过 HTTPS 网站打开，或在电脑使用 localhost。直接打开 ZIP 内的 HTML 无法使用相机。'); return; }
    const token = ++generation.current;
    cameraOpening.current = token;
    const engine = new VoiceEngine(); audioRef.current = engine;
    let input: MediaStream | null = null;
    let processed: MediaStream | null = null;
    let tracker: FaceTracker | null = null;
    let ready = false;
    let audioShouldRun = false;
    const video = videoRef.current;
    const current = () => token === generation.current && audioRef.current === engine;
    const interrupted = (reason = '相机或声音被系统中断，请检查作品后重新开启相机。') => {
      if (!current()) return;
      setError(reason); void cameraStopRef.current();
    };
    // Install these before waiting for model downloads; an interrupted audio graph
    // must never become a seemingly ready camera after the download finishes.
    engine.onError = e => interrupted(e.message);
    engine.onStateChange = state => {
      if (state === 'error' || (audioShouldRun && state !== 'running')) interrupted('声音处理被系统中断，请检查作品后重新开启相机。');
    };
    const checkStreams = () => {
      if (engine.contextState !== 'running') throw new Error('声音处理未能运行，请重新开启相机。');
      if (!input?.getVideoTracks().some(track => track.readyState === 'live' && !track.muted)
        || !input.getAudioTracks().some(track => track.readyState === 'live' && !track.muted)
        || !processed?.getAudioTracks().some(track => track.readyState === 'live' && !track.muted)) {
        throw new Error('相机或麦克风已不可用，请重新开启相机。');
      }
    };
    setStatus('loading'); setLoadingText('正在申请相机与麦克风…');
    try {
      engine.prime(); // Remains inside the initiating tap, before the first await.
      input = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 },
      });
      if (!current()) return;
      inputRef.current = input;
      for (const track of input.getTracks()) {
        track.addEventListener('ended', () => interrupted());
        track.addEventListener('mute', () => { if (audioShouldRun) interrupted(); });
      }
      if (!video) throw new Error('相机预览未准备好，请重新打开页面。');
      video.srcObject = input; video.muted = true; video.playsInline = true;
      await video.play();
      if (!current()) return;
      const p = prefsRef.current;
      setLoadingText('正在开启实时声音处理…');
      processed = await engine.start(input, { preset: p.voice, intensity: p.intensity, monitor: false, syncOffsetMs: Math.max(0, p.sync) });
      if (!current()) return;
      processedRef.current = processed; audioShouldRun = true; checkStreams();
      for (const track of processed.getAudioTracks()) {
        track.addEventListener('ended', () => interrupted());
        track.addEventListener('mute', () => interrupted());
      }
      tracker = new FaceTracker(); trackerRef.current = tracker;
      await tracker.load(text => { if (current()) setLoadingText(text); });
      if (!current()) return;
      checkStreams();
      if (document.hidden) throw new Error('请回到拍摄页面后重新开启相机。');
      sceneRef.current?.setSource(video);
      liveRef.current = true; ready = true; setStatus('ready');
      setSampleURL('');
    } catch (e) {
      if (current()) { setError(cameraError(e)); await stopCamera(); }
    } finally {
      if (!ready) {
        // A cancelled startup may resolve after a newer camera has opened.
        // Dispose local objects and clear a shared ref only if it still owns them.
        try { tracker?.dispose(); } catch { /* The interrupted tracker may already be closed. */ }
        try { engine.stop(); } catch { /* Still release the owned microphone tracks. */ }
        input?.getTracks().forEach(track => track.stop());
        if (trackerRef.current === tracker) trackerRef.current = null;
        if (audioRef.current === engine) audioRef.current = null;
        if (inputRef.current === input) inputRef.current = null;
        if (processedRef.current === processed) processedRef.current = null;
        if (video && input && video.srcObject === input) { video.pause(); video.srcObject = null; }
      }
      if (cameraOpening.current === token) cameraOpening.current = null;
    }
  }

  async function startRecording() {
    if (roleBusyRef.current) return;
    if (recordStarting.current !== null || recordStopPromise.current || cameraStopPromise.current
      || sampleStarting.current !== null || sampleRecorder.current || recorderRef.current?.busy) return;
    if (!liveRef.current || !processedRef.current || !outputRef.current || !hasFace || !recorderRef.current || !audioRef.current) return;
    if (!window.MediaRecorder || !outputRef.current.captureStream) { setError('当前浏览器不支持录像，请更新 iOS 后使用 Safari。'); return; }
    const token = ++recordGeneration.current;
    const cameraToken = generation.current;
    const recorder = recorderRef.current, engine = audioRef.current, processed = processedRef.current, canvas = outputRef.current;
    const current = () => token === recordGeneration.current && cameraToken === generation.current && liveRef.current
      && recorderRef.current === recorder && audioRef.current === engine && processedRef.current === processed;
    let capture: MediaStream | null = null;
    let started = false;
    recordStarting.current = token; sessionClips.current = [];
    setStartingRecording(true); sampleAudioRef.current?.pause();
    setError(''); setProgress(null);
    try {
      await engine.resume();
      if (!current()) return;
      if (engine.contextState !== 'running' || !processed.getAudioTracks().some(track => track.readyState === 'live' && !track.muted)) {
        throw new Error('实时声音处理不可用，请重新开启相机。');
      }
      capture = canvas.captureStream(30); captureRef.current = capture;
      const thumbnailCanvas = document.createElement('canvas'); thumbnailCanvas.width = 180; thumbnailCanvas.height = 320;
      thumbnailCanvas.getContext('2d')!.drawImage(canvas, 0, 0, 180, 320);
      const p = prefsRef.current;
      await recorder.start(capture, processed, {
        character: role.name, voice: VOICE_PRESETS[prefs.voice].name, width: canvas.width, height: canvas.height,
        thumbnail: thumbnailCanvas.toDataURL('image/jpeg', 0.75),
      }, { segmentMinutes: p.segment, videoBitsPerSecond: p.quality === '1080p' ? 5500000 : 2800000 });
      if (!current()) {
        if (captureRef.current === capture && recorder.busy) await recorder.stop();
        return;
      }
      if (!recorder.busy) return;
      started = true; setRecording(true);
      void acquireWake(token, cameraToken);
    } catch (e) {
      if (current()) setError(messageOf(e));
      if (capture && captureRef.current === capture && recorder.busy) await recorder.stop();
    } finally {
      if (!started) {
        capture?.getTracks().forEach(track => track.stop());
        if (captureRef.current === capture) captureRef.current = null;
      }
      if (recordStarting.current === token) { recordStarting.current = null; setStartingRecording(false); }
    }
  }

  async function recordSample() {
    if (roleBusyRef.current) return;
    if (!liveRef.current || !processedRef.current || !audioRef.current || sampleStarting.current !== null || sampleRecorder.current
      || recordStarting.current !== null || recorderRef.current?.busy || recordStopPromise.current || cameraStopPromise.current) return;
    if (!window.MediaRecorder) { setError('当前浏览器不支持声音试听录制'); return; }
    const token = ++sampleGeneration.current;
    const cameraToken = generation.current, processed = processedRef.current, engine = audioRef.current;
    const current = () => token === sampleGeneration.current && cameraToken === generation.current && liveRef.current
      && processedRef.current === processed && audioRef.current === engine;
    let recorder: MediaRecorder | null = null;
    let started = false;
    sampleStarting.current = token; sampleAudioRef.current?.pause();
    setSampleURL(''); setError(''); setSampling(true); setSampleSeconds(5);
    try {
      await engine.resume();
      if (!current()) return;
      if (engine.contextState !== 'running' || !processed.getAudioTracks().some(track => track.readyState === 'live' && !track.muted)) {
        throw new Error('实时声音处理不可用，请重新开启相机。');
      }
      const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
      const sample = new MediaRecorder(processed, type ? { mimeType: type } : undefined);
      recorder = sample;
      const chunks: Blob[] = [];
      sample.ondataavailable = e => { if (e.data.size && current()) chunks.push(e.data); };
      sample.onstop = () => {
        if (!current() || sampleRecorder.current !== sample) return;
        if (sampleTimer.current) clearTimeout(sampleTimer.current);
        sampleTimer.current = null; sampleRecorder.current = null;
        setSampling(false); setSampleSeconds(0);
        const blob = new Blob(chunks, { type: sample.mimeType });
        if (blob.size) setSampleURL(URL.createObjectURL(blob));
        else setError('浏览器没有生成试听数据，请再试一次。');
      };
      const failed = () => {
        if (!current() || sampleRecorder.current !== sample) return;
        sampleGeneration.current++; sampleRecorder.current = null; sampleStarting.current = null;
        if (sampleTimer.current) clearTimeout(sampleTimer.current);
        sampleTimer.current = null; setSampling(false); setSampleSeconds(0); setError('声音试听失败，请重试。');
        if (sample.state !== 'inactive') { try { sample.stop(); } catch { /* Already interrupted. */ } }
      };
      sample.onerror = failed;
      sampleRecorder.current = sample; sample.start(); started = true;
      let seconds = 5;
      const tick = () => {
        if (!current() || sampleRecorder.current !== sample) return;
        seconds--; setSampleSeconds(seconds);
        if (seconds <= 0) {
          sampleTimer.current = setTimeout(failed, 5000);
          try { if (sample.state !== 'inactive') sample.stop(); } catch { failed(); }
        }
        else sampleTimer.current = setTimeout(tick, 1000);
      };
      sampleTimer.current = setTimeout(tick, 1000);
    } catch (e) {
      if (current()) { setSampling(false); setError(messageOf(e)); }
      if (sampleRecorder.current === recorder) sampleRecorder.current = null;
    } finally {
      if (sampleStarting.current === token) {
        sampleStarting.current = null;
        if (!started) setSampling(false);
      }
    }
  }

  function closeClip() {
    if (shareInFlight.current) return;
    clipGeneration.current++; preparedClip.current = null;
    setSelectedClip(null); setClipURL(''); setClipBusy(false);
    setRecordingClips([]); setClipError(''); setClipExportMessage('');
  }
  async function openClip(clip: ClipRecord) {
    const token = ++clipGeneration.current;
    preparedClip.current = null;
    setSelectedClip(clip); setClipURL(''); setClipBusy(true);
    setClipError(''); setClipExportMessage('');
    try {
      const blob = await getClipBlob(clip.id);
      if (token !== clipGeneration.current) return;
      const type = (blob.type || clip.mimeType).split(';')[0].trim();
      const ext = extensionForMime(type);
      const name = 'huashen-' + new Date(clip.createdAt).toISOString().replace(/[:.]/g, '-') + '.' + ext;
      const file = new File([blob], name, { type });
      preparedClip.current = { id: clip.id, file };
      setClipURL(URL.createObjectURL(file));
    } catch (e) { if (token === clipGeneration.current) setClipError('读取片段失败：' + messageOf(e)); }
    finally { if (token === clipGeneration.current) setClipBusy(false); }
  }
  async function exportClip(clip: ClipRecord, share: boolean) {
    if (shareInFlight.current) return;
    const prepared = preparedClip.current;
    if (!prepared || prepared.id !== clip.id) { notify('请等片段读取完成后，再点击保存。'); return; }
    const token = clipGeneration.current;
    setClipError(''); setClipExportMessage('');
    try {
      const { file } = prepared;
      if (share) {
        if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
          setClipError('当前浏览器无法分享这个视频，请使用“存储文件”保留副本。'); return;
        }
        shareInFlight.current = true; setClipSharing(true);
        // No await precedes this call: Safari requires the original button gesture.
        await navigator.share({ files: [file], title: clip.title });
        if (token === clipGeneration.current) setClipExportMessage('分享操作已结束。请到相册确认视频已保存；浏览器中的作品仍然保留。');
      } else {
        const url = URL.createObjectURL(file); const a = document.createElement('a');
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        setClipExportMessage('已发起文件下载，请在“文件”或下载列表中确认保存完成。');
      }
    } catch (e) {
      if (token !== clipGeneration.current) return;
      if (e instanceof DOMException && e.name === 'AbortError') setClipExportMessage('已取消分享，视频仍保留在作品中，可以稍后保存。');
      else setClipError('保存未完成：' + messageOf(e));
    } finally {
      shareInFlight.current = false; setClipSharing(false);
    }
  }
  async function removeClip() {
    if (!deleteTarget) return;
    const previewToken = clipGeneration.current;
    try {
      await deleteClip(deleteTarget.id);
      if (previewToken === clipGeneration.current && selectedClip?.id === deleteTarget.id) closeClip();
      setDeleteTarget(null); await refreshClips(); notify('片段已删除');
    } catch (e) { setError(messageOf(e)); }
  }

  async function switchView(next: 'studio' | 'clips') {
    if (locked || recordStarting.current !== null || sampleStarting.current !== null || cameraOpening.current !== null
      || recorderRef.current?.busy || cameraStopPromise.current || recordStopPromise.current || diagnosticRunningRef.current) return;
    if (next === 'clips') await stopCamera();
    setView(next);
  }

  function startDiagnostics() {
    if (diagnosticRunningRef.current || liveRef.current || inputRef.current || cameraOpening.current !== null || cameraStopPromise.current) return;
    diagnosticRunningRef.current = true; setDiagnosticLines([]); setDiagnosticRunning(true);
    void runDiagnostics(line => setDiagnosticLines(lines => [...lines, line]))
      .catch(e => setDiagnosticLines(lines => [...lines, '未通过：' + messageOf(e)]))
      .finally(() => { diagnosticRunningRef.current = false; setDiagnosticRunning(false); });
  }
  const sceneLabel = status === 'loading' ? loadingText : status === 'ready' ? hasFace ? '真人五官已连接' : '请正对镜头 · 正在找你' : '角色预览';

  return <div className="app-shell">
    <video ref={videoRef} className="camera-source" muted playsInline autoPlay aria-hidden="true" />
    <header className="app-header">
      <a className="brand" href="./" onClick={e => { e.preventDefault(); void switchView('studio'); }} aria-label="化身拍摄首页">
        <span className="brand-mark"><span /><span /></span>
        <span className="brand-name">化身<span>POCKET STUDIO</span></span>
      </a>
      <nav className="main-nav" aria-label="主导航">
        <button className={view === 'studio' ? 'active' : ''} onClick={() => void switchView('studio')} disabled={locked}><Icon name="camera" size={18} />拍摄</button>
        <button className={view === 'clips' ? 'active' : ''} onClick={() => void switchView('clips')} disabled={locked}><Icon name="grid" size={18} />作品{clips.length > 0 && <span className="count-badge">{clips.length}</span>}</button>
      </nav>
      <button className="icon-button" aria-label="设置" title="设置" onClick={() => setModal('settings')} disabled={locked}><Icon name="tune" /></button>
    </header>

    {error && <div className="error-banner" role="alert"><Icon name="info" /><span>{error}</span><button aria-label="关闭错误提示" onClick={() => setError('')}><Icon name="close" size={18} /></button></div>}

    <main className={view === 'studio' ? 'studio-main' : 'studio-main hidden'}>
      <div className="intro"><div><span className="eyebrow">YOUR OWN LITTLE STUDIO</span><h1>今天，换个身份。</h1><p>你的表情，角色的另一面。</p></div><span className="privacy-label"><Icon name="bolt" size={16} />本地处理 · 只属于你</span></div>
      <div className="studio-layout">
        <section className="stage-column" aria-label="实时角色画面">
          <div className="viewfinder">
            <canvas ref={outputRef} width="720" height="1280" aria-label="3D 角色与真人五官合成画面" />
            <div className="stage-top">
              <span className={'stage-pill' + (recording ? ' recording' : '')}>{recording ? <><i />{paused ? '已暂停' : 'REC'} {formatTime(progress?.elapsedMs ?? 0)}</> : <><Icon name="face" size={14} />{status === 'ready' ? '实时' : '预览'}</>}</span>
              <span className="stage-pill">{prefs.quality === '720p' ? '720' : '1080'} · 30</span>
            </div>
            <div className="stage-bottom"><span className={'tracking-label ' + (hasFace ? 'connected' : '')}>{status === 'loading' && <i className="spinner" />}{sceneLabel}</span><button className="glass-button" title="五官微调" aria-label="五官微调" disabled={locked} onClick={() => setModal('tuning')}><Icon name="tune" size={17} /></button></div>
            {status === 'off' && <div className="preview-note">开启相机，把你的表情交给它</div>}
          </div>
          <div className="capture-dock">
            <button className="dock-side" disabled={locked || status === 'off'} onClick={() => void stopCamera()} aria-label="关闭相机"><Icon name="close" /><span>关闭</span></button>
            <button className={'capture-button ' + (recording ? 'is-recording' : '')} disabled={!rendererReady || roleBusy || startingRecording || cameraClosing || saving || sampling || diagnosticRunning || status === 'loading' || (status === 'ready' && !hasFace && !recording)} onClick={() => status === 'off' ? void startCamera() : recording ? void stopRecording() : void startRecording()}>
              {status === 'loading' || startingRecording || cameraClosing || saving ? <i className="spinner" /> : <span className={status === 'off' ? 'capture-camera' : 'capture-symbol'}>{status === 'off' && <Icon name="camera" size={21} />}</span>}
              <span>{cameraClosing ? '正在关闭' : startingRecording ? '正在开始' : saving ? '正在保存' : status === 'loading' ? '正在准备' : status === 'off' ? '开启相机' : recording ? '结束录制' : '开始录制'}</span>
            </button>
            {recording ? <button className="dock-side" onClick={() => { if (paused) recorderRef.current?.resume(); else recorderRef.current?.pause(); }} disabled={saving}><Icon name={paused ? 'play' : 'pause'} /><span>{paused ? '继续' : '暂停'}</span></button> : <button className="dock-side" disabled={locked} onClick={() => void switchView('clips')}><Icon name="grid" /><span>作品</span></button>}
          </div>
          <div className="capture-caption">{recording ? '第 ' + (progress?.segment ?? 1) + ' 段 · ' + formatBytes(progress?.bytes ?? 0) + ' · 请保持前台' : prefs.segment ? '每 ' + prefs.segment + ' 分钟保存一个完整片段' : '连续录制 · 结束后保存'}</div>
        </section>

        <aside className="control-panel">
          <div className="panel-tabs" role="tablist" aria-label="拍摄选项">
            <button role="tab" aria-selected={panel === 'role'} className={panel === 'role' ? 'active' : ''} onClick={() => setPanel('role')}><Icon name="face" size={18} />角色</button>
            <button role="tab" aria-selected={panel === 'voice'} className={panel === 'voice' ? 'active' : ''} onClick={() => setPanel('voice')}><Icon name="mic" size={18} />声音</button>
            <button role="tab" aria-selected={panel === 'scene'} className={panel === 'scene' ? 'active' : ''} onClick={() => setPanel('scene')}><Icon name="sun" size={18} />场景</button>
          </div>

          {panel === 'role' && <div className="panel-content">
            <div className="section-heading"><h2>选一个今天的你</h2><span>{roles.length} 个角色</span></div>
            <div className="role-grid">{roles.map(r => <button key={r.id} className={'role-card ' + (prefs.character === r.id ? 'selected' : '')} disabled={locked} onClick={() => void selectCharacter(r.id)} aria-pressed={prefs.character === r.id}>
              <div className="role-picture" style={{ background: r.color }}>{thumbs[r.id] ? <img src={thumbs[r.id]} alt={r.name + ' 3D角色'} /> : <span className="role-placeholder">{r.symbol}</span>}{prefs.character === r.id && <span className="selection-check"><Icon name="check" size={13} /></span>}</div>
              <strong>{r.name}</strong><span>{r.tag}</span>
            </button>)}</div>
            <div className="role-import">
              <input ref={roleFileRef} type="file" accept=".zip,application/zip" className="hidden" aria-label="选择角色包 ZIP" disabled={locked} onChange={e => { const file = e.target.files?.[0]; if (file) void importRole(file); }} />
              <button className="secondary-button wide" disabled={locked} onClick={() => roleFileRef.current?.click()}>{roleBusy ? <i className="spinner" /> : <Icon name="spark" size={17} />}{roleBusy ? '正在准备角色…' : '导入角色包'}</button>
              <div className="role-import-links"><a href="./examples/coral-bot.zip" download onClick={e => { if (locked) e.preventDefault(); }}>下载示例角色</a><span>·</span><a href="./examples/CHARACTER_PACKS.md" target="_blank" rel="noreferrer" onClick={e => { if (locked) e.preventDefault(); }}>制作角色包</a></div>
              <p>支持适配后的轻量 GLB 角色。导入后只保存在这台设备。</p>
              {customPacks.length > 0 && <details className="role-manager"><summary>管理我的 {customPacks.length} 个角色</summary>{customPacks.map(pack => <div key={pack.id}><span>{pack.config.name}</span><button disabled={locked} aria-label={'移除角色' + pack.config.name} onClick={() => setDeleteRole(pack)}><Icon name="trash" size={16} /></button></div>)}</details>}
            </div>
            <div className="action-section"><div className="section-heading"><h2>给它一点动作</h2><span>点击即刻触发</span></div><div className="gesture-buttons"><button onClick={() => sceneRef.current?.gesture('wave')}><span>✋</span>打招呼</button><button onClick={() => sceneRef.current?.gesture('bounce')}><span>✨</span>小雀跃</button><button onClick={() => sceneRef.current?.gesture('nod')}><span>☺</span>点点头</button></div></div>
            <button className="setting-link" onClick={() => setModal('tuning')} disabled={locked}><span><Icon name="tune" size={17} />五官与构图</span><Icon name="arrow" size={16} /></button>
          </div>}

          {panel === 'voice' && <div className="panel-content">
            <div className="section-heading"><h2>给角色一个声音</h2><span>本地实时变声</span></div>
            <div className="voice-grid">{(Object.keys(VOICE_PRESETS) as VoiceId[]).map((id, index) => <button key={id} className={'voice-card ' + (prefs.voice === id ? 'selected' : '')} disabled={locked} onClick={() => { patch({ voice: id }); setSampleURL(''); }} aria-pressed={prefs.voice === id}><span className={'voice-glyph wave-' + index}><i /><i /><i /><i /><i /></span><strong>{VOICE_PRESETS[id].name}</strong><span>{VOICE_PRESETS[id].description}</span></button>)}</div>
            <label className="slider-label"><span>效果强度<strong>{Math.round(prefs.intensity * 100)}%</strong></span><input type="range" min="0" max="1" step="0.05" value={prefs.intensity} disabled={locked || prefs.voice === 'original'} onChange={e => { patch({ intensity: Number(e.target.value) }); setSampleURL(''); }} /></label>
            <div className="sound-test"><div className="mic-meter"><Icon name="mic" size={18} /><div><i style={{ width: Math.min(100, stats.level * 450) + '%' }} /></div><span>{status === 'ready' ? '麦克风已连接' : '开启相机后试听'}</span></div><button className="secondary-button" disabled={status !== 'ready' || locked} onClick={() => void recordSample()}><Icon name="play" size={16} />{sampling ? '请说一句话 · ' + sampleSeconds + ' 秒' : '录 5 秒，听听看'}</button>{sampleURL && !recording && !startingRecording && <audio ref={sampleAudioRef} controls src={sampleURL} className="sample-player" />}</div>
            <label className="toggle-row"><span>耳机实时监听<small>建议佩戴耳机，避免回声</small></span><input type="checkbox" checked={monitor} disabled={locked || status !== 'ready'} onChange={e => setMonitor(e.target.checked)} /><i /></label>
          </div>}

          {panel === 'scene' && <div className="panel-content">
            <div className="section-heading"><h2>让氛围刚刚好</h2><span>纯色摄影棚</span></div>
            <div className="scene-list">{SCENES.map(s => <button key={s.id} className={'scene-option ' + (prefs.scene === s.id ? 'selected' : '')} disabled={locked} onClick={() => patch({ scene: s.id })}><span className={'scene-swatch ' + s.id} style={{ background: s.color }} /><span><strong>{s.name}</strong><small>{s.id === 'studio' ? '温暖柔光，轻松出镜' : s.id === 'mint' ? '清爽薄荷，呼吸一下' : '深蓝背景，安静发光'}</small></span>{prefs.scene === s.id && <Icon name="check" size={18} />}</button>)}</div>
            <label className="slider-label"><span>角色大小<strong>{Math.round(prefs.zoom * 100)}%</strong></span><input type="range" min="0.8" max="1.3" step="0.05" value={prefs.zoom} disabled={locked} onChange={e => patch({ zoom: Number(e.target.value) })} /></label>
            <label className="toggle-row"><span>跟随头部<small>跟着你的点头、摇头轻轻转动</small></span><input type="checkbox" checked={prefs.followHead} disabled={locked} onChange={e => patch({ followHead: e.target.checked })} /><i /></label>
          </div>}
          <div className="panel-footer"><Icon name="info" size={16} /><span>正对镜头、光线柔和，表情会更自然。</span><button onClick={() => setModal('help')} aria-label="查看使用提示"><Icon name="arrow" size={15} /></button></div>
        </aside>
      </div>
    </main>

    {view === 'clips' && <main className="clips-main">
      <div className="intro"><div><span className="eyebrow">MADE BY YOU</span><h1>你的作品。</h1><p>{clips.length ? clips.length + ' 个片段，留住每一种有趣。' : '每一种身份，都值得留下。'}</p></div><button className="secondary-button" onClick={() => void switchView('studio')}><Icon name="camera" size={18} />去拍一个</button></div>
      {clips.length === 0 ? <div className="empty-state"><div className="empty-symbol"><Icon name="camera" size={42} /></div><h2>你的第一个角色，正在等你。</h2><p>选一个形象，录下你的声音和表情。</p><button className="primary-button" onClick={() => void switchView('studio')}>开始拍摄</button></div> : <><div className="clips-notice">作品保存在这台设备。重要片段请及时导出到“文件”或相册。</div><div className="clips-grid">{clips.map(clip => <article className="clip-card" key={clip.id}>
        <button className="clip-preview" onClick={() => void openClip(clip)}>{clip.thumbnail ? <img src={clip.thumbnail} alt="" /> : <Icon name="camera" size={40} />}<span className="clip-play"><Icon name="play" size={24} /></span><span className="clip-duration">{formatTime(clip.durationMs)}</span>{clip.status !== 'ready' && <span className="clip-status">未完整结束</span>}</button>
        <div className="clip-info"><strong>{clip.character}</strong><span>{clip.voice} · {formatBytes(clip.size)}</span><small>{new Date(clip.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small><div className="clip-actions"><button onClick={() => void openClip(clip)}><Icon name="share" size={16} />保存</button><button aria-label={'删除' + clip.title} onClick={() => setDeleteTarget(clip)}><Icon name="trash" size={17} /></button></div></div>
      </article>)}</div></>}
    </main>}

    <footer className="app-footer"><span>化身 · 为每一种有趣而生</span><button onClick={() => setModal('help')}>添加到主屏幕<Icon name="share" size={14} /></button></footer>
    {toast && <div className="toast" role="status"><Icon name="check" size={17} />{toast}</div>}

    {modal && <div className="modal-backdrop" onClick={() => !diagnosticRunning && setModal(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'settings' ? '设置' : modal === 'tuning' ? '五官与构图' : '使用提示'} onClick={e => e.stopPropagation()}>
      <div className="modal-heading"><h2>{modal === 'settings' ? '拍摄设置' : modal === 'tuning' ? '五官与构图' : '把小小工作室装进口袋'}</h2><button className="icon-button" aria-label="关闭面板" disabled={diagnosticRunning} onClick={() => setModal(null)}><Icon name="close" /></button></div>
      {modal === 'settings' && <>
        <label className="select-row"><span>录制画质<small>720p 更适合持续拍摄</small></span><select value={prefs.quality} disabled={locked} onChange={e => patch({ quality: e.target.value as Quality })}><option value="720p">720p · 流畅</option><option value="1080p">1080p · 清晰</option></select></label>
        <label className="select-row"><span>分段保存<small>分段间可能有短暂停顿</small></span><select value={prefs.segment} disabled={locked} onChange={e => patch({ segment: Number(e.target.value) as Preferences['segment'] })}><option value="3">每 3 分钟</option><option value="5">每 5 分钟</option><option value="10">每 10 分钟</option><option value="0">连续录制</option></select></label>
        <label className="slider-label"><span>音画同步补偿<strong>{prefs.sync > 0 ? '+' : ''}{prefs.sync} ms</strong></span><input type="range" min="-200" max="200" step="10" value={prefs.sync} disabled={locked} onChange={e => patch({ sync: Number(e.target.value) })} /><small>声音先到向右调，声音较晚向左调。先试录一段再微调。</small></label>
        <div className="settings-info"><span>当前画面<strong>{stats.fps} fps</strong></span><span>本地作品<strong>{formatBytes(clips.reduce((n, c) => n + c.size, 0))}</strong></span><span>离线资源<strong>{offline === 'ready' ? '已准备' : offline === 'loading' ? '正在准备' : '需联网加载'}</strong></span></div>
        {storage.quota > 0 && <p className="small-note">浏览器可用空间估计：{formatBytes(Math.max(0, storage.quota - storage.usage))}，实际写入仍以系统为准。</p>}
        <button className="secondary-button wide" disabled={status !== 'off' || cameraClosing || diagnosticRunning} onClick={startDiagnostics}><Icon name="bolt" size={17} />{diagnosticRunning ? '正在自检…' : status !== 'off' ? '关闭相机后可运行自检' : '运行设备兼容性自检'}</button>
        {diagnosticLines.length > 0 && <div className="diagnostic-log" role="status">{diagnosticLines.map((line, i) => <p key={i}>{line}</p>)}</div>}
        <div className="version-row"><span>化身 {VERSION}</span><button disabled={locked || diagnosticRunning} onClick={async () => {
          if (updateReady && swRef.current?.waiting) { await stopCamera(); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); swRef.current.waiting.postMessage({ type: 'SKIP_WAITING' }); }
          else { try { await swRef.current?.update(); notify('已检查更新；有新版本时按钮会提示。'); } catch { notify('暂时无法检查更新，请联网后重试。'); } }
        }}><Icon name="refresh" size={14} />{updateReady ? '更新并重启' : '检查更新'}</button></div>
      </>}
      {modal === 'tuning' && <>
        <p className="small-note">微调会记住在「{role.name}」上。建议开启相机，边看边调。</p>
        {([
          ['eyeScale', '眼睛大小', 0.65, 1.5, 0.05],
          ['eyeSpread', '眼睛间距', 0.75, 1.25, 0.025],
          ['mouthScale', '嘴巴大小', 0.65, 1.5, 0.05],
          ['mouthY', '嘴巴上下', -0.2, 0.2, 0.02],
          ['feather', '边缘柔和', 0.1, 0.65, 0.05],
        ] as [keyof FaceTuning, string, number, number, number][]).map(([key, name, min, max, step]) => <label className="slider-label" key={key}><span>{name}<strong>{Number(tuning[key]).toFixed(2)}</strong></span><input type="range" min={min} max={max} step={step} value={tuning[key]} disabled={locked} onChange={e => patchTuning({ [key]: Number(e.target.value) })} /></label>)}
        <button className="secondary-button wide" onClick={() => patchTuning(DEFAULT_TUNING)} disabled={locked}><Icon name="refresh" size={16} />恢复默认五官</button>
      </>}
      {modal === 'help' && <>
        <div className="install-card"><span className="brand-mark"><span /><span /></span><div><strong>化身</strong><p>像 App 一样，从主屏幕打开。</p></div></div>
        <ol className="help-steps"><li>在 iPhone 的 <strong>Safari</strong> 中打开你的 HTTPS 网站。</li><li>点击分享，选择<strong>添加到主屏幕</strong>；如有选项，打开“作为网页 App 打开”。</li><li>首次开启相机时，允许<strong>摄像头和麦克风</strong>访问。</li></ol>
        <h3>拍得更顺手</h3><ul className="help-list"><li>保持正面、柔和光线和小幅度转头。</li><li>录制时保持前台。锁屏、来电或切换 App 可能中断录制。</li><li>默认每 3 分钟保存一个完整片段，片段之间可能有短暂停顿。</li><li>变声在本机实时完成，属于声音效果，不是 AI 音色克隆。</li><li>用“保存”导出成片；浏览器草稿不等于永久备份。</li></ul>
        <p className="small-note">首次联网打开会准备离线资源；系统清理缓存后需重新联网。在角色页可导入适配后的 GLB 角色包，或下载示例角色试用。</p>
      </>}
    </section></div>}

    {selectedClip && <div className="modal-backdrop" onClick={closeClip}><section className="modal playback-modal" role="dialog" aria-modal="true" aria-label={recordingClips.length ? '录制完成，保存到相册' : '作品预览'} onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeClip(); } }}>
      <div className="modal-heading"><h2>{recordingClips.length ? '录好了，记得存到相册' : selectedClip.character}</h2><button className="icon-button" aria-label="关闭作品预览" autoFocus disabled={clipSharing} onClick={closeClip}><Icon name="close" /></button></div>
      {recordingClips.length > 0 && <>
        <p className="small-note">本次录制有 {recordingClips.length} 个完整片段，已保存在浏览器中。点击下方按钮，在系统分享菜单中选择“存储视频”保存到相册。</p>
        <p className="small-note warning">清理浏览器数据可能删除这里的作品。请在相册中确认保存成功；没有“存储视频”选项时，可选择“存储文件”。</p>
        {recordingClips.length > 1 && <label className="select-row"><span>选择片段<small>请逐段保存</small></span><select aria-label="本次录制片段" value={selectedClip.id} disabled={clipSharing} onChange={e => { const clip = recordingClips.find(item => item.id === e.target.value); if (clip) void openClip(clip); }}>{recordingClips.map((clip, index) => <option key={clip.id} value={clip.id}>第 {index + 1} 段 · {formatTime(clip.durationMs)}</option>)}</select></label>}
        <p className="small-note">{selectedClip.character} · {formatTime(selectedClip.durationMs)} · {formatBytes(selectedClip.size)}</p>
      </>}
      {selectedClip.status !== 'ready' && <p className="small-note warning">这个片段未正常结束，可能无法播放。可以尝试导出已保存的数据。</p>}
      {clipBusy ? <p className="small-note" role="status">正在准备视频，完成后即可保存…</p> : !recordingClips.length && clipURL && <video className="clip-video" src={clipURL} controls playsInline preload="metadata" onError={() => notify('这个片段无法在当前浏览器播放，可尝试保存后用视频播放器打开。')} />}
      {clipError && <p className="small-note warning" role="alert">{clipError}</p>}
      {!clipBusy && !clipURL && <button className="secondary-button" onClick={() => void openClip(selectedClip)}>重新读取片段</button>}
      {clipExportMessage && <p className="small-note" role="status">{clipExportMessage}</p>}
      <div className="playback-actions"><button className="primary-button" disabled={clipBusy || !clipURL || clipSharing} onClick={() => exportClip(selectedClip, true)}><Icon name="share" size={17} />{clipSharing ? '正在分享…' : recordingClips.length ? '打开系统分享菜单' : '保存 / 分享'}</button><button className="secondary-button" disabled={clipBusy || !clipURL || clipSharing} onClick={() => exportClip(selectedClip, false)}><Icon name="download" size={17} />存储文件</button>{recordingClips.length > 0 && <button className="secondary-button" disabled={clipSharing} onClick={closeClip}>稍后保存</button>}</div>
    </section></div>}
    {deleteTarget && <div className="modal-backdrop confirm-layer"><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-label="删除片段"><h2>删除这个片段？</h2><p>删除后无法恢复，已导出的视频不受影响。</p><div className="playback-actions"><button className="secondary-button" onClick={() => setDeleteTarget(null)}>取消</button><button className="danger-button" onClick={() => void removeClip()}>删除</button></div></section></div>}
    {deleteRole && <div className="modal-backdrop confirm-layer"><section className="modal confirm-modal" role="dialog" aria-modal="true" aria-label="移除角色"><h2>移除「{deleteRole.config.name}」？</h2><p>从本机角色库中移除。已录制的视频不受影响；以后可重新导入原始 ZIP。</p><div className="playback-actions"><button className="secondary-button" disabled={roleBusy} onClick={() => setDeleteRole(null)}>取消</button><button className="danger-button" disabled={roleBusy} onClick={() => void removeRole()}>{roleBusy ? '正在移除…' : '移除'}</button></div></section></div>}
  </div>;
}
