import { VoiceEngine } from './audio';
import { FaceTracker } from './tracker';
import { ClipRecorder, RECORDING_PROFILES } from './recorder';
import { deleteClip, getClipBlob, listClips } from './storage';
import type { ClipRecord, Quality } from '../types';

function withTimeout<T>(task: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), milliseconds);
    task.then(value => { clearTimeout(timeout); resolve(value); }, error => { clearTimeout(timeout); reject(error); });
  });
}

/** Decode the exported clip through to the end without playing the test tone aloud. */
async function validatePlayback(blob: Blob, width: number, height: number): Promise<void> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  // Safari can defer decoding detached or display:none media. Keep a tiny on-page surface.
  video.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:2147483647';
  document.body.append(video);
  let frameCallback: number | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        error ? reject(error) : resolve();
      };
      let decodedFrame = false;
      const timeout = setTimeout(() => finish(new Error('测试录像未能播到结尾，请保持页面在前台后重试。')), 10000);
      const checkFrame = () => {
        if (video.videoWidth !== width || video.videoHeight !== height) finish(new Error('录像画面尺寸与所选画质不符。'));
        else if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) finish(new Error('浏览器未能解码录像画面。'));
        else decodedFrame = true;
      };
      video.onerror = () => finish(new Error('浏览器无法解码刚录制的视频。'));
      video.onended = () => finish(decodedFrame && video.currentTime > 0 ? undefined : new Error('测试录像没有可播放的画面。'));
      if (typeof video.requestVideoFrameCallback === 'function') {
        frameCallback = video.requestVideoFrameCallback(checkFrame);
      } else video.onloadeddata = checkFrame;
      video.src = url;
      video.load();
      void video.play().catch(error => finish(error));
    });
  } finally {
    if (frameCallback !== undefined) video.cancelVideoFrameCallback(frameCallback);
    video.onloadeddata = null;
    video.onerror = null;
    video.onended = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

export async function runDiagnostics(report: (line: string) => void, quality: Quality): Promise<void> {
  let context: AudioContext | null = null;
  let oscillator: OscillatorNode | null = null;
  let testInput: MediaStream | null = null;
  let engine: VoiceEngine | null = null;
  let tracker: FaceTracker | null = null;
  let recorder: ClipRecorder | null = null;
  let frame = 0;
  let stream: MediaStream | null = null;
  let saved: ClipRecord | null = null;
  let failure: Error | null = null;
  let observing = false;
  try {
    if (!window.isSecureContext) throw new Error('需要 HTTPS 或 localhost。');
    if (document.hidden) throw new Error('请保持页面在前台运行自检。');
    report('HTTPS 安全环境正常');
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('当前浏览器不支持画面录制。');
    report('画面采集与录像接口可用');
    const AudioContextCtor = window.AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) throw new Error('当前浏览器不支持实时音频处理。');
    // Both contexts must be created/resumed before the first await in this click handler.
    context = new AudioContextCtor();
    const resume = context.resume();
    void resume.catch(() => {});
    engine = new VoiceEngine();
    engine.prime();
    await withTimeout(resume, 6000, '测试音频未能启动，请点击自检按钮重试。');
    oscillator = context.createOscillator();
    oscillator.frequency.value = 220;
    const gain = context.createGain();
    gain.gain.value = 0.12;
    const destination = context.createMediaStreamDestination();
    testInput = destination.stream;
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    engine.onError = error => { failure ??= error; };
    engine.onStateChange = state => {
      if (observing && state !== 'running') failure ??= new Error('实时变声音频在自检中被暂停或中断。');
    };
    const testContext = context;
    context.onstatechange = () => {
      if (observing && testContext.state !== 'running') failure ??= new Error('合成测试音在自检中被暂停或中断。');
    };
    const audio = await withTimeout(engine.start(testInput, {
      preset: 'bright', intensity: 0.7, monitor: false, syncOffsetMs: 0,
    }), 7000, '实时变声模块启动超时。');
    if (engine.contextState !== 'running' || context.state !== 'running') throw new Error('音频处理未进入运行状态。');
    if (!audio.getAudioTracks().some(track => track.readyState === 'live')) throw new Error('处理后的音轨不可用。');
    observing = true;
    report('实时变声模块已启动（使用合成测试音）');

    const canvas = document.createElement('canvas');
    const { width, height, videoBitsPerSecond } = RECORDING_PROFILES[quality];
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建测试画面。');
    ctx.scale(width / 360, height / 640);
    const paint = () => {
      const t = performance.now();
      ctx.fillStyle = '#253b38'; ctx.fillRect(0, 0, 360, 640);
      ctx.fillStyle = '#f5b46b'; ctx.beginPath(); ctx.arc(180 + Math.sin(t / 300) * 55, 290, 55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '22px sans-serif'; ctx.fillText('设备自检 · 合成画面', 65, 450);
      frame = requestAnimationFrame(paint);
    };
    paint();
    stream = canvas.captureStream(30);
    if (!stream.getVideoTracks().some(track => track.readyState === 'live')) throw new Error('测试画面的采集轨道不可用。');
    recorder = new ClipRecorder({
      onClipSaved: clip => { saved = clip; },
      onError: error => { failure ??= error; report('录像错误：' + error.message); },
    });
    report('正在测试所选画质 ' + width + ' × ' + height);
    await recorder.start(stream, audio, { character: '设备自检', voice: '合成测试音', width, height }, {
      segmentMinutes: 0, videoBitsPerSecond,
    });
    await new Promise(resolve => setTimeout(resolve, 2000));
    if (failure) throw failure;
    if (document.hidden || engine.contextState !== 'running') throw new Error('自检被系统暂停，请保持页面在前台后重试。');
    if (engine.getLevel() < 0.001) throw new Error('实时声音处理没有收到有效的测试信号。');
    if (!audio.getAudioTracks().some(track => track.readyState === 'live')) throw new Error('处理后的音轨已中断。');
    await recorder.stop();
    if (failure) throw failure;
    if (!saved) throw new Error('录制未生成完整文件。');
    const clip = saved as ClipRecord;
    if (clip.status !== 'ready' || clip.error) throw new Error(clip.error || '测试录像未完整保存。');
    const blob = await getClipBlob(clip.id);
    if (blob.size < 1000) throw new Error('录像文件为空。');
    report('音频处理收到有效信号，已生成 ' + clip.mimeType + '，' + Math.round(blob.size / 1024) + ' KB');
    await validatePlayback(blob, width, height);
    report('导出文件尺寸正确，已静音播放到结尾');
    const clips = await listClips();
    if (!clips.some(c => c.id === clip.id && c.status === 'ready' && !c.error)) throw new Error('本地作品读取失败。');
    await deleteClip(clip.id);
    saved = null;
    report('本地保存、读取与删除正常');
    tracker = new FaceTracker();
    await withTimeout(tracker.load(() => {}), 30000, '人脸模型加载超时，请检查资源是否已完整上传。');
    report('人脸模型已成功加载');
    if (failure) throw failure;
    report('基础管线自检通过。请用“录 5 秒”试听真实声音，再验证真人五官与长时间录制。');
  } finally {
    observing = false;
    cancelAnimationFrame(frame);
    await recorder?.stop().catch(() => {});
    if (saved) await deleteClip((saved as ClipRecord).id).catch(() => {});
    stream?.getTracks().forEach(track => track.stop());
    testInput?.getTracks().forEach(track => track.stop());
    engine?.stop();
    tracker?.dispose();
    if (oscillator) {
      try { oscillator.stop(); } catch { /* The oscillator may not have started. */ }
      oscillator.disconnect();
    }
    if (context) {
      context.onstatechange = null;
      if (context.state !== 'closed') await context.close().catch(() => {});
    }
  }
}
