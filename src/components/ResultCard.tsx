import React, { useState } from 'react';

export interface VideoInfo {
  id: string;
  title: string;
  author: string;
  duration?: number;
  durationLabel?: string;
  thumbnail: string;
  url?: string;
  heights?: number[];
}

interface ResultCardProps {
  video: VideoInfo;
  apiBase?: string;
}

const AUDIO_BITRATES = [128, 192, 256, 320];
const DEFAULT_HEIGHTS = [1080, 720, 480, 360];

export function ResultCard({ video, apiBase = '' }: ResultCardProps) {
  const [mode, setMode] = useState<'video' | 'audio'>('video');
  const [selectedHeight, setSelectedHeight] = useState<number>(360);
  const [selectedBitrate, setSelectedBitrate] = useState<number>(128);

  // Live download progress states
  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadedMB, setDownloadedMB] = useState('0.00');
  const [totalMB, setTotalMB] = useState('...');
  const [speed, setSpeed] = useState('0.00');
  const [statusText, setStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const videoUrl = video.url || `https://www.youtube.com/watch?v=${video.id}`;
  const availableHeights =
    video.heights && video.heights.length > 0 ? video.heights : DEFAULT_HEIGHTS;

  const cleanTitle = (video.title || 'ytpull')
    .replace(/[\\/:*?"<>|]+/g, '')
    .trim()
    .slice(0, 80) || 'ytpull';

  async function handleDownloadWithProgress() {
    if (isDownloading) return;

    setIsDownloading(true);
    setErrorMsg('');
    setProgress(0);
    setDownloadedMB('0.00');
    setTotalMB('...');
    setSpeed('0.00');
    setStatusText('Preparing link...');

    const params = new URLSearchParams({
      url: videoUrl,
      type: mode,
      title: cleanTitle,
      proxy: '1',
    });
    if (mode === 'video') {
      params.set('height', String(selectedHeight));
    } else {
      params.set('bitrate', String(selectedBitrate));
    }

    const downloadUrl = `${apiBase}/api/download?${params.toString()}`;

    try {
      const res = await fetch(downloadUrl);
      if (!res.ok) {
        let serverErr = `Server error (${res.status})`;
        try {
          const errJson = await res.json();
          if (errJson?.error) serverErr = errJson.error;
        } catch {
          /* ignore */
        }
        throw new Error(serverErr);
      }

      const contentType = res.headers.get('content-type') || '';
      const contentDisposition = res.headers.get('content-disposition') || '';
      const contentLength = res.headers.get('content-length');
      const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

      if (totalBytes > 0) {
        setTotalMB((totalBytes / (1024 * 1024)).toFixed(2));
      }

      // Extract filename from server header if available
      let filename = `${cleanTitle}.${mode === 'video' ? 'mp4' : 'm4a'}`;
      const match = contentDisposition.match(/filename="([^"]+)"/i);
      if (match && match[1]) {
        filename = match[1];
      }

      setStatusText('Downloading...');

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('Streaming is not supported in this browser.');
      }

      const chunks: Uint8Array[] = [];
      let receivedBytes = 0;
      const startTime = Date.now();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          receivedBytes += value.length;

          const elapsedSec = Math.max((Date.now() - startTime) / 1000, 0.1);
          const mbDone = receivedBytes / (1024 * 1024);
          setDownloadedMB(mbDone.toFixed(2));
          setSpeed((mbDone / elapsedSec).toFixed(2));

          if (totalBytes > 0) {
            setProgress(Math.min(100, Math.round((receivedBytes / totalBytes) * 100)));
          }
        }
      }

      const finalMime = contentType.includes('video')
        ? 'video/mp4'
        : contentType.includes('mpeg')
          ? 'audio/mpeg'
          : 'audio/mp4';

      const blob = new Blob(chunks, { type: finalMime });
      const blobUrl = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      setProgress(100);
      setStatusText('Download complete!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Download failed. Please try again.');
      setStatusText('');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div
      style={{
        background: '#131318',
        border: '1px solid #262632',
        borderRadius: '18px',
        overflow: 'hidden',
        color: '#f4f4f8',
        maxWidth: '460px',
        margin: '0 auto',
        boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
      }}
    >
      {/* Thumbnail */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#000' }}>
        <img
          src={video.thumbnail}
          alt={video.title}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        {video.durationLabel && (
          <span
            style={{
              position: 'absolute',
              bottom: '8px',
              right: '8px',
              background: 'rgba(0,0,0,0.8)',
              color: '#fff',
              fontSize: '12px',
              padding: '2px 8px',
              borderRadius: '6px',
              fontWeight: 600,
            }}
          >
            {video.durationLabel}
          </span>
        )}
      </div>

      {/* Details */}
      <div style={{ padding: '16px' }}>
        <h3
          style={{
            margin: '0 0 6px 0',
            fontSize: '16px',
            lineHeight: '1.35',
            fontWeight: 700,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {video.title}
        </h3>
        {video.author && (
          <p style={{ margin: '0 0 14px 0', fontSize: '13px', color: '#a0a0b2' }}>
            {video.author}
          </p>
        )}

        {/* Mode Toggle */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            background: '#1c1c24',
            padding: '4px',
            borderRadius: '10px',
            marginBottom: '12px',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('video');
              setErrorMsg('');
            }}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '14px',
              background: mode === 'video' ? '#ec4899' : 'transparent',
              color: mode === 'video' ? '#fff' : '#a0a0b2',
            }}
          >
            Video
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('audio');
              setErrorMsg('');
            }}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '14px',
              background: mode === 'audio' ? '#ec4899' : 'transparent',
              color: mode === 'audio' ? '#fff' : '#a0a0b2',
            }}
          >
            Audio
          </button>
        </div>

        {/* Quality Selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
          {mode === 'video'
            ? availableHeights.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSelectedHeight(h)}
                  style={{
                    flex: '1 1 45%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 600,
                    background: selectedHeight === h ? 'rgba(236,72,153,0.18)' : '#1c1c24',
                    color: selectedHeight === h ? '#f472b6' : '#c8c8d8',
                    border: selectedHeight === h ? '1px solid #ec4899' : '1px solid #2b2b38',
                  }}
                >
                  {h}p {h >= 1080 ? '· Full HD' : h >= 720 ? '· HD' : h >= 480 ? '· SD' : ''}
                </button>
              ))
            : AUDIO_BITRATES.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setSelectedBitrate(b)}
                  style={{
                    flex: '1 1 45%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 600,
                    background: selectedBitrate === b ? 'rgba(236,72,153,0.18)' : '#1c1c24',
                    color: selectedBitrate === b ? '#f472b6' : '#c8c8d8',
                    border: selectedBitrate === b ? '1px solid #ec4899' : '1px solid #2b2b38',
                  }}
                >
                  {b} kbps · MP3
                </button>
              ))}
        </div>

        {/* Download Button */}
        <button
          type="button"
          onClick={handleDownloadWithProgress}
          disabled={isDownloading}
          style={{
            width: '100%',
            padding: '13px 16px',
            borderRadius: '12px',
            border: 'none',
            cursor: isDownloading ? 'not-allowed' : 'pointer',
            fontSize: '15px',
            fontWeight: 700,
            color: '#fff',
            background: isDownloading
              ? '#4b5563'
              : 'linear-gradient(90deg, #ec4899 0%, #8b5cf6 100%)',
          }}
        >
          {isDownloading
            ? `${statusText || 'Downloading...'} ${progress}%`
            : mode === 'video'
              ? `Download ${selectedHeight}p MP4`
              : `Download ${selectedBitrate} kbps MP3`}
        </button>

        {/* Live Progress Bar */}
        {(isDownloading || progress === 100) && !errorMsg && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 12px',
              background: '#1c1c24',
              borderRadius: '10px',
              border: '1px solid #2b2b38',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12px',
                color: '#e4e4ef',
                marginBottom: '6px',
                fontWeight: 600,
              }}
            >
              <span>{progress}%</span>
              <span>
                {downloadedMB} MB / {totalMB} MB
              </span>
              <span>{speed} MB/s</span>
            </div>
            <div
              style={{
                width: '100%',
                height: '6px',
                background: '#2f2f3d',
                borderRadius: '4px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progress}%`,
                  height: '100%',
                  background: progress === 100 ? '#22c55e' : '#ec4899',
                  transition: 'width 0.15s ease',
                }}
              />
            </div>
            {progress === 100 && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: '#4ade80', fontWeight: 600 }}>
                Saved to your Downloads!
              </div>
            )}
          </div>
        )}

        {/* Error Box */}
        {errorMsg && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 12px',
              background: 'rgba(239,68,68,0.12)',
              border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: '10px',
              color: '#fca5a5',
              fontSize: '12px',
            }}
          >
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}

export default ResultCard;
