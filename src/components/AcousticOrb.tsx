import React, { useEffect, useRef } from 'react';
import { ConnectionState } from '../hooks/useJarvisLive';

interface AcousticOrbProps {
  connectionState: ConnectionState;
  isMuted: boolean;
  isJarvisSpeaking: boolean;
  inputAnalyserRef: React.RefObject<AnalyserNode | null>;
  outputAnalyserRef: React.RefObject<AnalyserNode | null>;
  onToggleSession: () => void;
}

export const AcousticOrb: React.FC<AcousticOrbProps> = ({
  connectionState,
  isMuted,
  isJarvisSpeaking,
  inputAnalyserRef,
  outputAnalyserRef,
  onToggleSession,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let animationFrameId = 0;
    let phase = 0;
    const inputBins = new Uint8Array(64);
    const outputBins = new Uint8Array(64);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 248;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;

      let inputEnergy = 0;
      let outputEnergy = 0;

      if (connectionState === 'connected') {
        if (inputAnalyserRef.current && !isMuted) {
          inputAnalyserRef.current.getByteFrequencyData(inputBins);
          let sum = 0;
          for (let i = 0; i < inputBins.length; i++) sum += inputBins[i];
          inputEnergy = sum / (inputBins.length * 255);
        }
        if (outputAnalyserRef.current) {
          outputAnalyserRef.current.getByteFrequencyData(outputBins);
          let sum = 0;
          for (let i = 0; i < outputBins.length; i++) sum += outputBins[i];
          outputEnergy = sum / (outputBins.length * 255);
        }
      }

      const activeEnergy = isJarvisSpeaking
        ? Math.max(outputEnergy, 0.14)
        : inputEnergy;

      // Outer architectural reference ring
      ctx.beginPath();
      ctx.arc(cx, cy, 102, 0, Math.PI * 2);
      ctx.strokeStyle =
        connectionState === 'connected'
          ? 'rgba(244, 241, 234, 0.14)'
          : 'rgba(244, 241, 234, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Secondary subtle inner guide ring
      ctx.beginPath();
      ctx.arc(cx, cy, 74, 0, Math.PI * 2);
      ctx.strokeStyle =
        isJarvisSpeaking
          ? 'rgba(212, 175, 55, 0.25)'
          : 'rgba(244, 241, 234, 0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Primary harmonic waveform contour
      const points = 96;
      const baseRadius = 86;
      const motionScale = prefersReducedMotion ? 0 : 1;

      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const binIndex = Math.floor(((i % points) / points) * 32);
        const rawBin = isJarvisSpeaking
          ? outputBins[binIndex] / 255
          : !isMuted
            ? inputBins[binIndex] / 255
            : 0;

        const harmonic =
          connectionState === 'connected'
            ? Math.sin(angle * 3 + phase * 1.4) * (2.5 + activeEnergy * 10) * motionScale +
              Math.cos(angle * 5 - phase * 0.9) * (1.2 + rawBin * 14) * motionScale
            : connectionState === 'connecting'
              ? Math.sin(angle * 2 + phase * 2) * 3 * motionScale
              : Math.sin(angle * 2 + phase * 0.4) * 1.2 * motionScale;

        const r = baseRadius + harmonic;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();

      if (isJarvisSpeaking) {
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.92)';
        ctx.lineWidth = 1.6;
      } else if (connectionState === 'connected') {
        ctx.strokeStyle =
          activeEnergy > 0.05
            ? 'rgba(244, 241, 234, 0.85)'
            : 'rgba(244, 241, 234, 0.48)';
        ctx.lineWidth = 1.35;
      } else if (connectionState === 'connecting') {
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
        ctx.lineWidth = 1.2;
      } else {
        ctx.strokeStyle = 'rgba(244, 241, 234, 0.24)';
        ctx.lineWidth = 1;
      }
      ctx.stroke();

      // Inner minimal resonance ring
      ctx.beginPath();
      const innerR =
        52 +
        (connectionState === 'connected'
          ? activeEnergy * 12 * motionScale
          : 0);
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = isJarvisSpeaking
        ? 'rgba(212, 175, 55, 0.42)'
        : connectionState === 'connected'
          ? 'rgba(244, 241, 234, 0.22)'
          : 'rgba(244, 241, 234, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      phase += 0.035;
      animationFrameId = window.requestAnimationFrame(draw);
    };

    animationFrameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(animationFrameId);
  }, [connectionState, inputAnalyserRef, isJarvisSpeaking, isMuted, outputAnalyserRef]);

  const statusLabel =
    connectionState === 'connecting'
      ? 'Connecting...'
      : connectionState === 'connected'
        ? isJarvisSpeaking
          ? 'Jarvis speaking'
          : isMuted
            ? 'Microphone muted'
            : 'Listening'
        : 'Ready to speak';

  return (
    <div className="flex flex-col items-center justify-center py-6">
      <button
        type="button"
        onClick={onToggleSession}
        aria-label={
          connectionState === 'connected'
            ? 'End voice session with Jarvis'
            : 'Start voice session with Jarvis'
        }
        className="group relative flex h-[248px] w-[248px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
      >
        <canvas
          ref={canvasRef}
          className="h-[248px] w-[248px] transition-transform duration-200 ease-out group-hover:scale-[1.015]"
        />
        <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-serif text-2xl font-normal tracking-wide text-[#F4F1EA]">
            {connectionState === 'connected' ? 'Live' : 'Jarvis'}
          </span>
          <span className="mt-1 text-xs tracking-wider text-[#A19E95]">
            {statusLabel}
          </span>
        </span>
      </button>
    </div>
  );
};
