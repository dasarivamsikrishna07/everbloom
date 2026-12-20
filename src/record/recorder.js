// Records the WebGL canvas (plus the Web Audio mix) with MediaRecorder.
const TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export function recordingSupported() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

export function startRecording(canvas, audioStream, fps = 30) {
  const video = canvas.captureStream(fps);
  const tracks = [...video.getVideoTracks(), ...(audioStream ? audioStream.getAudioTracks() : [])];
  const stream = new MediaStream(tracks);
  const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  let rec;
  try {
    rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 14_000_000 });
  } catch {
    rec = new MediaRecorder(stream); // some browsers reject the options; let them choose
  }
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start(250);
  const stopTracks = () => video.getTracks().forEach((t) => t.stop());
  return {
    stop: () => new Promise((resolve, reject) => {
      const finish = () => {
        stopTracks();
        if (!chunks.length) { reject(new Error('Nothing was recorded')); return; }
        const type = rec.mimeType || mimeType || 'video/webm';
        resolve({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
      };
      rec.onerror = () => { stopTracks(); reject(new Error('Recording failed')); };
      // If the browser already stopped the recorder, onstop has fired and would never fire again.
      if (rec.state === 'inactive') { finish(); return; }
      rec.onstop = finish;
      rec.stop();
    }),
    cancel: () => { rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); stopTracks(); },
  };
}

export function download(blob, ext) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const name = `everbloom-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.${ext}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}
