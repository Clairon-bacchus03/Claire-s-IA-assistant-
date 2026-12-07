import React, { useEffect, useState } from 'react';
import { ArrowUpRight, FileText, X } from 'lucide-react';
import { CLAIRE_PROFILE } from '../data/claireProfile';

interface ClaireDossierProps {
  onAskJarvis: (prompt: string) => void;
}

export const ClaireDossier: React.FC<ClaireDossierProps> = ({ onAskJarvis }) => {
  const [isPdfOpen, setIsPdfOpen] = useState(false);

  useEffect(() => {
    if (!isPdfOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPdfOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPdfOpen]);

  return (
    <section
      id="dossier"
      className="border-t border-white/[0.08] py-16 md:py-20"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.14em] text-[#D4AF37] uppercase">
            Candidate Dossier
          </p>
          <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-[#F4F1EA] md:text-4xl">
            {CLAIRE_PROFILE.name}
          </h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#A19E95]">
            {CLAIRE_PROFILE.headline} · {CLAIRE_PROFILE.targetRole}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsPdfOpen(true)}
            className="inline-flex items-center gap-2 border border-white/[0.14] bg-[#0B0B0D] px-4 py-2.5 text-sm font-medium text-[#F4F1EA] transition-colors duration-200 hover:border-[#D4AF37]/60 hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>View CV PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskJarvis(
                "Jarvis, faisons un rapide débriefing de mon CV pour vérifier les points clés à mettre en avant devant l'Automobile Club de l'Ouest."
              )
            }
            className="inline-flex items-center gap-2 bg-[#F4F1EA] px-4 py-2.5 text-sm font-medium text-[#050505] transition-colors duration-200 hover:bg-[#D4AF37] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37] whitespace-nowrap shrink-0"
          >
            <span>Rehearse CV with Jarvis</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Contact & Linguistic Summary */}
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-white/[0.08] py-4 text-sm text-[#A19E95]">
        <span>{CLAIRE_PROFILE.location}</span>
        <span aria-hidden="true">·</span>
        <span>{CLAIRE_PROFILE.email}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono text-xs tabular-nums">{CLAIRE_PROFILE.phone}</span>
        <span aria-hidden="true">·</span>
        <span>
          {CLAIRE_PROFILE.languages.map((l) => `${l.name} (${l.level})`).join(' · ')}
        </span>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Experience Column */}
        <div className="lg:col-span-7">
          <h3 className="font-serif text-2xl font-normal text-[#F4F1EA]">
            Expériences
          </h3>
          <div className="mt-6 divide-y divide-white/[0.08]">
            {CLAIRE_PROFILE.experiences.map((exp) => (
              <article key={`${exp.organization}-${exp.period}`} className="py-6 first:pt-0">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <h4 className="text-base font-medium text-[#F4F1EA]">
                    {exp.organization} — {exp.role}
                  </h4>
                  <span className="font-mono text-xs text-[#A19E95] tabular-nums shrink-0">
                    {exp.period} · {exp.duration}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A19E95]">{exp.location}</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#C8C4BA]">
                  {exp.highlights.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>

        {/* Education, Skills & Interests Column */}
        <div className="lg:col-span-5 space-y-10">
          <div>
            <h3 className="font-serif text-2xl font-normal text-[#F4F1EA]">
              Éducation
            </h3>
            <div className="mt-6 divide-y divide-white/[0.08]">
              {CLAIRE_PROFILE.education.map((edu) => (
                <div key={edu.institution} className="py-4 first:pt-0">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-sm font-medium text-[#F4F1EA]">
                      {edu.institution}
                    </p>
                    <span className="font-mono text-xs text-[#A19E95] tabular-nums shrink-0">
                      {edu.period}
                    </span>
                  </div>
                  <p className="mt-1 text-[14px] text-[#C8C4BA]">{edu.degree}</p>
                  <p className="mt-0.5 text-xs text-[#A19E95]">{edu.location}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/[0.08] pt-8">
            <h3 className="font-serif text-2xl font-normal text-[#F4F1EA]">
              Compétences & Centres d’intérêt
            </h3>
            <p className="mt-4 text-[14px] leading-relaxed text-[#C8C4BA]">
              {CLAIRE_PROFILE.skills.join(' · ')}
            </p>
            <p className="mt-4 text-[14px] leading-relaxed text-[#A19E95]">
              <span className="text-[#F4F1EA]">Centres d’intérêt : </span>
              {CLAIRE_PROFILE.interests.join(' · ')}
            </p>
          </div>
        </div>
      </div>

      {/* Unobstructed Lightbox for Claire's Attached PDF */}
      {isPdfOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Claire Dumont CV PDF"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm md:p-8"
        >
          <div className="flex h-[88vh] w-full max-w-5xl flex-col border border-white/[0.12] bg-[#0B0B0D]">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
              <div>
                <p className="text-sm font-medium text-[#F4F1EA]">
                  CV_Claire_Dumont.pdf
                </p>
                <p className="text-xs text-[#A19E95]">
                  Automobile Club de l'Ouest · Master Ingénierie d'affaires
                </p>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={CLAIRE_PROFILE.cvPdfPath}
                  download="CV_Claire_Dumont.pdf"
                  className="text-xs font-medium text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
                >
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={() => setIsPdfOpen(false)}
                  aria-label="Close PDF viewer"
                  className="inline-flex h-10 w-10 items-center justify-center text-[#A19E95] transition-colors hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <iframe
              src={CLAIRE_PROFILE.cvPdfPath}
              title="Claire Dumont Curriculum Vitae"
              className="h-full w-full flex-1 bg-[#141416]"
            />
          </div>
        </div>
      )}
    </section>
  );
};
