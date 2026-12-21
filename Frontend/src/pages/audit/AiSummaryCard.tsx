import React from 'react';
import { Sparkles, CheckCircle2, Lightbulb } from 'lucide-react';
import { AuditLogAiSummary } from '../../services/audit.service';

export const AiSummaryCard: React.FC<{ data: AuditLogAiSummary }> = ({ data }) => (
  <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-corporate-border pb-3">
      <div className="flex items-center gap-2 font-bold text-corporate-navy">
        <Sparkles className="w-5 h-5 text-amber-500" />
        <span>Ringkasan Aktivitas AI (Google Gemini)</span>
      </div>
      <span className="text-[11px] text-corporate-slate">
        Menganalisis {data.totalLogsAnalyzed} log terbaru • {new Date(data.generatedAt).toLocaleString('id-ID')}
      </span>
    </div>

    <p className="text-sm text-slate-700 leading-relaxed">{data.summary}</p>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-[#F8FAFC] p-4 rounded-xl border border-corporate-border">
        <h3 className="text-xs font-bold text-corporate-navy uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Pola Terdeteksi
        </h3>
        <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
          {data.notablePatterns.map((item, i) => (<li key={i}>{item}</li>))}
        </ul>
      </div>
      <div className="bg-[#F8FAFC] p-4 rounded-xl border border-corporate-border">
        <h3 className="text-xs font-bold text-corporate-navy uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Lightbulb className="w-4 h-4 text-amber-500" /> Rekomendasi
        </h3>
        <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
          {data.recommendations.map((item, i) => (<li key={i}>{item}</li>))}
        </ul>
      </div>
    </div>
  </div>
);
