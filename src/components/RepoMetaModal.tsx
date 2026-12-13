import React, { useState } from 'react';
import { X, Copy, Check, Github, Code2, Tag, Sparkles, BookOpen } from 'lucide-react';

interface RepoMetaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RepoMetaModal: React.FC<RepoMetaModalProps> = ({ isOpen, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const metadata = {
    repoNames: [
      { name: 'pulsecraft-studio', desc: 'Recommended flagship name' },
      { name: 'avee-music-visualizer', desc: 'Avee Player & music creators' }
    ],
    shortDescription:
      'High-performance Web Audio API visualizer studio with automatic beat detection, Avee/Trap Nation templates, 60M+ long audio clipper, transition engine, and video export.',
    topics: [
      'audio-visualizer',
      'music-visualizer',
      'web-audio-api',
      'canvas-animation',
      'beat-detection',
      'video-generator',
      'react',
      'typescript',
      'tailwind-css'
    ],
    technologies: {
      runtime: 'Vite 8 static SPA (Vercel Zero-Config)',
      frontend: 'React 19, TypeScript, Tailwind CSS v4',
      audioEngine: 'Web Audio API (AnalyserNode FFT & procedural synth)',
      graphics: 'HTML5 2D Canvas (damped spring physics, kinetic transitions)',
      exportEngine: 'Offscreen Headless MediaStream + MediaRecorder'
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 font-mono-tech text-black">
      <div className="relative w-full max-w-2xl bg-[#F2F1ED] border-2 border-black shadow-[8px_8px_0_#FF3B00] p-6 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b-[1.5px] border-black shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-black text-white">
              <Github className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display-condensed text-xl font-bold uppercase tracking-wide">
                PULSECRAFT ARCHITECTURE & REPO
              </h3>
              <p className="text-[11px] text-[#62615C]">Build v2.4.0 Technical Specification</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-black bg-[#F7F6F2] hover:bg-black hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto py-5 space-y-5 pr-1 text-xs">
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B00] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              REPOSITORY NAMES
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {metadata.repoNames.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-black"
                >
                  <div>
                    <span className="font-bold block">{item.name}</span>
                    <span className="text-[10px] text-[#62615C]">{item.desc}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(item.name, `name_${idx}`)}
                    className="p-1.5 border border-black bg-white hover:bg-black hover:text-white ml-2"
                  >
                    {copiedKey === `name_${idx}` ? (
                      <Check className="w-3.5 h-3.5 text-[#FF3B00]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B00] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                DESCRIPTION
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(metadata.shortDescription, 'desc')}
                className="text-[10px] font-bold hover:text-[#FF3B00] flex items-center gap-1"
              >
                {copiedKey === 'desc' ? 'COPIED' : 'COPY'}
              </button>
            </div>
            <div className="p-3 bg-[#F7F6F2] border border-black leading-relaxed">
              {metadata.shortDescription}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B00] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" />
              TOPICS
            </span>
            <div className="flex flex-wrap gap-1.5 p-3 bg-[#F7F6F2] border border-black">
              {metadata.topics.map((t) => (
                <span key={t} className="text-[10px] bg-white border border-black px-2 py-0.5">
                  #{t}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3B00] flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5" />
              TECH STACK
            </span>
            <div className="p-3 bg-[#F7F6F2] border border-black space-y-2 text-[11px]">
              <div>
                <strong>Runtime:</strong> {metadata.technologies.runtime}
              </div>
              <div>
                <strong>Frontend:</strong> {metadata.technologies.frontend}
              </div>
              <div>
                <strong>Audio:</strong> {metadata.technologies.audioEngine}
              </div>
              <div>
                <strong>Graphics:</strong> {metadata.technologies.graphics}
              </div>
              <div>
                <strong>Export:</strong> {metadata.technologies.exportEngine}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t-[1.5px] border-black flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-white bg-black hover:bg-[#FF3B00] uppercase cursor-pointer"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
};
