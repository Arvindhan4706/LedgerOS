"use client";

import React, { useEffect, useState } from "react";
import { LayoutTemplate, Plus, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";

interface TemplateRow {
  id: string;
  name: string;
  layoutType: string;
  primaryColor: string;
  headerText: string | null;
  footerText: string | null;
  isDefault: boolean;
}

function TemplatesInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `templates:${business.id}`;
  const [templates, setTemplates] = useState<TemplateRow[]>(() => getCached<TemplateRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<TemplateRow[]>(cacheKey) === undefined);
  const [name, setName] = useState("");
  const [layoutType, setLayoutType] = useState<"modern" | "classic" | "minimal">("modern");
  const [primaryColor, setPrimaryColor] = useState(business.brandColor || "#4338CA");
  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState(business.defaultInvoiceFooter || "");
  const [showLogo, setShowLogo] = useState(true);
  const [isDefault, setIsDefault] = useState(true);

  const load = async () => {
    try {
      const res = await fetch(`/api/templates?businessId=${business.id}`, { cache: "no-store" });
      if (res.ok) {
        const list = (await res.json()).templates || [];
        setTemplates(list);
        setCached(cacheKey, list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        name,
        layoutType,
        primaryColor,
        headerText,
        footerText,
        showLogo,
        isDefault,
      }),
    });
    if (res.ok) {
      toast({ variant: "success", title: "Template saved" });
      setName("");
      load();
    } else {
      toast({ variant: "error", title: "Could not save template" });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/templates?id=${id}&businessId=${business.id}`, { method: "DELETE" });
    if (res.ok) toast({ variant: "success", title: "Template deleted" });
    else toast({ variant: "error", title: "Could not delete template" });
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 glass-card rounded-3xl p-5">
        <h2 className="text-sm font-bold mb-4">PDF Branding & Templates</h2>
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold mb-1">Template Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Clean Indigo"
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Style</label>
              <select
                value={layoutType}
                onChange={(e) => setLayoutType(e.target.value as typeof layoutType)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              >
                <option value="modern">Modern</option>
                <option value="classic">Classic</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Brand Color</label>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-200"
              />
            </div>
          </div>
          <input
            type="text"
            placeholder="Header Text (Optional)"
            value={headerText}
            onChange={(e) => setHeaderText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <input
            type="text"
            placeholder="Personalized Footer (Optional)"
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <div className="flex gap-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} />
              Show Business Logo
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              Set Default
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-2 font-semibold btn-espresso rounded-full inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Save Template
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white text-slate-900 border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="h-2 rounded-full mb-4" style={{ backgroundColor: primaryColor }} />
          {headerText && <div className="text-[11px] text-slate-400 mb-2">{headerText}</div>}
          <div className="flex justify-between items-center">
            <div className="font-bold text-base">{business.name}</div>
            <div className="font-extrabold text-sm" style={{ color: primaryColor }}>
              LIVE PREVIEW ({layoutType.toUpperCase()})
            </div>
          </div>
          <div className="mt-4 h-16 border border-dashed border-slate-200 rounded flex items-center justify-center text-xs text-slate-400">
            Itemized Line Items & Total Summary
          </div>
          {footerText && <div className="text-[11px] text-slate-400 mt-4">{footerText}</div>}
        </div>

        {loading && templates.length === 0 ? (
          <LoadingPill label="Loading templates..." />
        ) : templates.length === 0 ? (
          <EmptyState
            icon={<LayoutTemplate className="w-5 h-5" />}
            title="No custom templates saved"
            description="Create a branded PDF template on the left."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {templates.map((t) => (
              <div
                key={t.id}
                className="glass-card rounded-3xl p-4 flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.primaryColor }} />
                    {t.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {t.layoutType} {t.isDefault ? "· Default" : ""}
                  </div>
                </div>
                <button type="button" onClick={() => handleDelete(t.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <AppShell title="PDF Templates & Branding">
      {({ business }) => <TemplatesInner business={business} />}
    </AppShell>
  );
}
