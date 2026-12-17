"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { acquisitionChannels, type AcquisitionChannel, type BudgetAction } from "@/lib/lead-generator/types";
import { coveredStates, type Lead, type LeadSource } from "@/lib/lead";
import { MONTHLY_BUDGET_CAP_MYR } from "@/lib/lead-generator/budget-planner";
import { planMonthlyBudget } from "@/lib/lead-generator/budget-planner";
import { rankGeoTargets } from "@/lib/lead-generator/geo-planner";
import { supabase } from "@/lib/supabase";

const channelLabels: Record<AcquisitionChannel, string> = {
  meta_ads: "Meta Ads (Facebook / Instagram)",
  tiktok_ads: "TikTok Ads",
  google_ads: "Google Ads",
  seo: "SEO",
  whatsapp: "WhatsApp",
};

const sourceLabels: Record<LeadSource, string> = {
  meta_ads: "Meta Ads",
  tiktok_ads: "TikTok Ads",
  google_ads: "Google Ads",
  seo: "SEO",
  whatsapp: "WhatsApp",
  legacy: "Rekod lama",
  unknown: "Belum dikenal pasti",
};

type Metrics = {
  todayLeads: number;
  todaySales: number;
  monthLeads: number;
  monthQualifiedLeads: number;
  monthSales: number;
};

type ChannelMetric = {
  id: number;
  channel: AcquisitionChannel;
  state: string;
  spend_myr: number;
  pending_spend_myr: number;
  lead_count: number;
  qualified_lead_count: number;
  sales_count: number;
};

type BudgetPlanRow = {
  channel: AcquisitionChannel;
  action: BudgetAction;
  monthly_budget_myr: number;
};

function getMalaysiaPeriods(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const year = part("year");
  const month = part("month");
  const date = `${year}-${month}-${part("day")}`;
  const nextDate = new Date(`${date}T00:00:00+08:00`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const nextDateString = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(nextDate);
  const nextMonthYear = Number(month) === 12 ? Number(year) + 1 : Number(year);
  const nextMonth = Number(month) === 12 ? "01" : String(Number(month) + 1).padStart(2, "0");

  return {
    todayStart: new Date(`${date}T00:00:00+08:00`).toISOString(),
    tomorrowStart: new Date(`${nextDateString}T00:00:00+08:00`).toISOString(),
    monthStart: new Date(`${year}-${month}-01T00:00:00+08:00`).toISOString(),
    monthKey: `${year}-${month}-01`,
    nextMonthStart: new Date(`${nextMonthYear}-${nextMonth}-01T00:00:00+08:00`).toISOString(),
    monthLabel: new Intl.DateTimeFormat("ms-MY", {
      timeZone: "Asia/Kuala_Lumpur",
      month: "long",
      year: "numeric",
    }).format(now),
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ms-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatMyr(value: number) {
  return `RM${value.toLocaleString("ms-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function moneyTotal<T>(rows: T[], read: (row: T) => number) {
  return rows.reduce((total, row) => total + Number(read(row) || 0), 0);
}

export default function Dashboard() {
  const [email, setEmail] = useState("");
  const [currentEmail, setCurrentEmail] = useState("");
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [channelMetrics, setChannelMetrics] = useState<ChannelMetric[]>([]);
  const [budgetPlans, setBudgetPlans] = useState<BudgetPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingLink, setSendingLink] = useState(false);
  const [workingLeadId, setWorkingLeadId] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const periods = useMemo(() => getMalaysiaPeriods(), []);

  const planningState = useMemo(() => {
    const snapshots = acquisitionChannels.map((channel) => {
      const channelRows = channelMetrics.filter((row) => row.channel === channel);
      const planRows = budgetPlans.filter((row) => row.channel === channel);
      return {
        channel,
        spentMyr: moneyTotal(channelRows, (row) => row.spend_myr),
        pendingSpendMyr: moneyTotal(channelRows, (row) => row.pending_spend_myr),
        allocatedBudgetMyr: moneyTotal(planRows, (row) => row.monthly_budget_myr),
        leadCount: moneyTotal(channelRows, (row) => row.lead_count),
        qualifiedLeadCount: moneyTotal(channelRows, (row) => row.qualified_lead_count),
        salesCount: moneyTotal(channelRows, (row) => row.sales_count),
      };
    });

    try {
      return { plan: planMonthlyBudget(snapshots), error: "" };
    } catch (error) {
      return {
        plan: null,
        error: error instanceof Error ? error.message : "Budget planner gagal menyediakan cadangan.",
      };
    }
  }, [channelMetrics, budgetPlans]);

  const geoRankings = useMemo(() => rankGeoTargets(
    channelMetrics.map((row) => ({
      state: row.state,
      spendMyr: Number(row.spend_myr),
      pendingSpendMyr: Number(row.pending_spend_myr),
      qualifiedLeadCount: Number(row.qualified_lead_count),
    })),
  ), [channelMetrics]);

  const loadDashboard = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage("");

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) {
      setErrorMessage("Sesi log masuk tidak dapat disahkan. Sila log masuk semula.");
      setCurrentEmail("");
      setLoading(false);
      return;
    }
    if (!user) {
      setCurrentEmail("");
      setLoading(false);
      return;
    }
    setCurrentEmail(user.email ?? "");

    const { data: isOwner, error: ownerError } = await supabase.rpc("is_app_owner");
    if (ownerError || !isOwner) {
      setErrorMessage("Akaun ini belum dibenarkan melihat dashboard pemilik.");
      setLoading(false);
      return;
    }

    const [
      todayLeadResult,
      todaySalesResult,
      monthLeadResult,
      monthQualifiedResult,
      monthSalesResult,
      recentLeadsResult,
      channelMetricsResult,
      budgetPlanResult,
    ] = await Promise.all([
      supabase.from("leads").select("id", { count: "exact", head: true })
        .gte("created_at", periods.todayStart).lt("created_at", periods.tomorrowStart),
      supabase.from("leads").select("id", { count: "exact", head: true })
        .gte("sold_at", periods.todayStart).lt("sold_at", periods.tomorrowStart),
      supabase.from("leads").select("id", { count: "exact", head: true })
        .gte("created_at", periods.monthStart).lt("created_at", periods.nextMonthStart),
      supabase.from("leads").select("id", { count: "exact", head: true })
        .eq("screening_status", "genuine")
        .gte("created_at", periods.monthStart).lt("created_at", periods.nextMonthStart),
      supabase.from("leads").select("id", { count: "exact", head: true })
        .gte("sold_at", periods.monthStart).lt("sold_at", periods.nextMonthStart),
      supabase.from("leads")
        .select("id,name,whatsapp,address,state,created_at,sold_at,screening_status,screening_reason,source_channel")
        .order("created_at", { ascending: false }).limit(25),
      supabase.from("channel_daily_metrics")
        .select("id,channel,state,spend_myr,pending_spend_myr,lead_count,qualified_lead_count,sales_count")
        .gte("metric_date", periods.monthKey).lt("metric_date", periods.nextMonthStart.slice(0, 10)),
      supabase.from("channel_budget_plans")
        .select("channel,action,monthly_budget_myr")
        .eq("budget_month", periods.monthKey),
    ]);

    const firstError = todayLeadResult.error ?? todaySalesResult.error ??
      monthLeadResult.error ?? monthQualifiedResult.error ?? monthSalesResult.error ??
      recentLeadsResult.error ?? channelMetricsResult.error ?? budgetPlanResult.error;
    if (firstError) {
      setErrorMessage("Data dashboard tidak dapat dimuat. Semak migrasi Supabase dan cuba lagi.");
      setLoading(false);
      return;
    }

    setMetrics({
      todayLeads: todayLeadResult.count ?? 0,
      todaySales: todaySalesResult.count ?? 0,
      monthLeads: monthLeadResult.count ?? 0,
      monthQualifiedLeads: monthQualifiedResult.count ?? 0,
      monthSales: monthSalesResult.count ?? 0,
    });
    setLeads((recentLeadsResult.data ?? []) as Lead[]);
    setChannelMetrics((channelMetricsResult.data ?? []) as ChannelMetric[]);
    setBudgetPlans((budgetPlanResult.data ?? []) as BudgetPlanRow[]);
    setLoading(false);
  }, [periods]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setSendingLink(true);
    setNotice("");
    setErrorMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });
    setSendingLink(false);
    if (error) {
      setErrorMessage("Pautan log masuk tidak dapat dihantar. Pastikan akaun anda telah dijemput dalam Supabase Auth.");
      return;
    }
    setNotice("Pautan log masuk telah dihantar jika alamat ini ialah akaun yang dijemput.");
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      setErrorMessage("Log keluar tidak berjaya. Sila cuba lagi.");
      return;
    }
    setCurrentEmail("");
    setMetrics(null);
    setLeads([]);
    setChannelMetrics([]);
    setBudgetPlans([]);
    setErrorMessage("");
  }

  async function markAsSold(leadId: string) {
    if (!supabase) return;
    setWorkingLeadId(leadId);
    setErrorMessage("");
    const { data, error } = await supabase
      .from("leads")
      .update({ sold_at: new Date().toISOString() })
      .eq("id", leadId)
      .is("sold_at", null)
      .select("id");
    setWorkingLeadId("");

    if (error || !data?.length) {
      setErrorMessage("Status jualan tidak dapat dikemas kini. Muat semula dan cuba lagi.");
      return;
    }
    await loadDashboard();
  }

  if (!supabase) {
    return (
      <section className="dashboard-message-card">
        <p className="eyebrow">KONFIGURASI DIPERLUKAN</p>
        <h1>Sambungkan Supabase</h1>
        <p>Isi URL projek dan anon key dalam fail <code>.env.local</code>, kemudian mulakan semula aplikasi.</p>
      </section>
    );
  }

  if (loading && !currentEmail) {
    return <section className="dashboard-message-card"><p className="eyebrow">DASHBOARD PEMILIK</p><p>Memeriksa sesi...</p></section>;
  }

  if (!currentEmail) {
    return (
      <section className="login-layout">
        <div className="login-copy">
          <p className="eyebrow"><span className="live-dot" /> RUANG PEMILIK</p>
          <h1>Lead yang lebih<br /><span>berkualiti.</span></h1>
          <p>Dashboard dan keputusan bajet hanya untuk akaun pemilik yang dibenarkan.</p>
          <div className="login-lock"><span aria-hidden="true">⌑</span> Data lead dan prestasi saluran dilindungi oleh polisi database.</div>
        </div>
        <form className="form-card login-card" onSubmit={handleLogin}>
          <div className="form-heading">
            <p className="eyebrow">LOG MASUK PEMILIK</p>
            <h2>Lubukduit</h2>
            <p>Masukkan e-mel akaun pemilik untuk menerima pautan log masuk.</p>
          </div>
          <label>
            E-mel pemilik
            <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="nama@contoh.com" required type="email" value={email} />
          </label>
          {notice && <p className="form-success" role="status">{notice}</p>}
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          <button className="button button-primary full-width" disabled={sendingLink} type="submit">
            {sendingLink ? "Menghantar pautan..." : "Hantar pautan log masuk"}
          </button>
          <p className="form-footnote">Akaun perlu dijemput oleh pemilik projek Supabase terlebih dahulu.</p>
        </form>
      </section>
    );
  }

  if (errorMessage && !metrics) {
    return (
      <section className="dashboard-message-card">
        <p className="eyebrow">AKSES PEMILIK</p>
        <h1>Tidak dapat memuatkan dashboard</h1>
        <p className="form-error" role="alert">{errorMessage}</p>
        <button className="button button-secondary" onClick={handleSignOut} type="button">Log keluar</button>
      </section>
    );
  }

  const monthlySpend = moneyTotal(channelMetrics, (row) => row.spend_myr);
  const pendingSpend = moneyTotal(channelMetrics, (row) => row.pending_spend_myr);
  const remainingBudget = Math.max(0, MONTHLY_BUDGET_CAP_MYR - monthlySpend - pendingSpend);
  const costPerSale = metrics?.monthSales
    ? monthlySpend / metrics.monthSales
    : null;
  const conversionRate = metrics?.monthLeads
    ? ((metrics.monthSales / metrics.monthLeads) * 100)
    : 0;
  const qualifiedProgress = Math.min(
    100,
    Math.round(((metrics?.monthQualifiedLeads ?? 0) / 50) * 100),
  );
  const budgetProgress = Math.min(
    100,
    Math.round((monthlySpend / MONTHLY_BUDGET_CAP_MYR) * 100),
  );

  return (
    <section className="dashboard-content">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow"><span className="live-dot" /> AI LEAD GENERATOR</p>
          <h1>Lead Unifi <span>optimizer.</span></h1>
          <p className="dashboard-subtitle">Prestasi saluran dan bajet pemasaran untuk {periods.monthLabel}.</p>
        </div>
        <div className="account-actions">
          <span className="account-email">{currentEmail}</span>
          <button className="button button-secondary button-small" onClick={handleSignOut} type="button">Log keluar</button>
        </div>
      </div>

      {errorMessage && <p className="form-error dashboard-error" role="alert">{errorMessage}</p>}

      <div className="metric-grid">
        <article className="metric-card metric-card-accent">
          <div className="metric-topline"><span>LEAD HARI INI</span><span className="metric-icon">↗</span></div>
          <strong className="metric-number">{metrics?.todayLeads ?? "—"}</strong>
          <p>Lead diterima dari connector</p>
        </article>
        <article className="metric-card">
          <div className="metric-topline"><span>LEAD BERKUALITI BULAN INI</span><span className="metric-icon">✓</span></div>
          <strong className="metric-number">{metrics?.monthQualifiedLeads ?? "—"} <small>/ 50</small></strong>
          <p>CPA sasaran RM20 bagi setiap lead berkualiti</p>
        </article>
        <article className="metric-card">
          <div className="metric-topline"><span>BAJET DIGUNAKAN</span><span className="metric-icon">↘</span></div>
          <strong className="metric-number">{formatMyr(monthlySpend)}</strong>
          <p>{pendingSpend > 0 ? `${formatMyr(pendingSpend)} spend belum disahkan` : "Spend semua saluran bulan ini"}</p>
        </article>
        <article className="metric-card">
          <div className="metric-topline"><span>BAKI DARI RM1,000</span><span className="metric-icon">◎</span></div>
          <strong className="metric-number">{formatMyr(remainingBudget)}</strong>
          <p>Baki selepas spend dan pending spend</p>
        </article>
      </div>

      <div className="dashboard-lower-grid">
        <section className="progress-card">
          <div className="section-heading">
            <div><p className="eyebrow">TARGET LOCK</p><h2>Ringkasan bulan ini</h2></div>
            <span className="month-pill">{periods.monthLabel}</span>
          </div>
          <div className="target-row">
            <div className="target-label"><span>Lead berkualiti</span><strong>{metrics?.monthQualifiedLeads ?? 0} <small>/ 50 sasaran bajet</small></strong></div>
            <div className="progress-track progress-track-green"><span style={{ width: `${qualifiedProgress}%` }} /></div>
          </div>
          <div className="target-row">
            <div className="target-label"><span>Bajet bulanan</span><strong>{formatMyr(monthlySpend)} <small>/ RM1,000</small></strong></div>
            <div className="progress-track"><span style={{ width: `${budgetProgress}%` }} /></div>
          </div>
          <div className="target-summary">
            <div><span>Sales bulan ini</span><strong>{metrics?.monthSales ?? 0}</strong></div>
            <div><span>Sales hari ini</span><strong>{metrics?.todaySales ?? 0}</strong></div>
            <div><span>CPA per sale</span><strong>{costPerSale === null ? "—" : formatMyr(costPerSale)}</strong></div>
            <div><span>Conversion</span><strong>{conversionRate.toFixed(1)}%</strong></div>
          </div>
          <p className="target-footnote">CPA auto-rule ialah kos ÷ lead berkualiti. CPA per sale dipaparkan berasingan dan tidak mencetuskan rule RM20.</p>
        </section>

        <section className="recent-card channel-card">
          <div className="section-heading">
            <div><p className="eyebrow">PRESTASI SUMBER</p><h2>Saluran acquisition</h2></div>
            <span className="lead-count">{acquisitionChannels.length} saluran</span>
          </div>
          <p className="planner-preview-note">Cadangan planner ialah preview sahaja; connector belum disambungkan dan tiada bajet iklan diubah.</p>
          {planningState.error && <p className="form-error" role="alert">{planningState.error}</p>}
          {planningState.plan && <p className="planner-preview-note">Belum diagihkan selepas cadangan: {formatMyr(planningState.plan.unallocatedAfterPlanMyr)}.</p>}
          <div className="channel-table-wrap">
            <table className="channel-table">
              <thead>
                <tr><th>Saluran</th><th>Spend</th><th>Lead berkualiti</th><th>CPA lead</th><th>CPA sale</th><th>Cadangan cap</th><th>Keputusan</th></tr>
              </thead>
              <tbody>
                {acquisitionChannels.map((channel) => {
                  const rows = channelMetrics.filter((row) => row.channel === channel);
                  const spend = moneyTotal(rows, (row) => row.spend_myr);
                  const qualifiedLeads = moneyTotal(rows, (row) => row.qualified_lead_count);
                  const sales = moneyTotal(rows, (row) => row.sales_count);
                  const cpl = qualifiedLeads > 0 ? spend / qualifiedLeads : null;
                  const cps = sales > 0 ? spend / sales : null;
                  const plans = budgetPlans.filter((row) => row.channel === channel);
                  const persistedBudget = moneyTotal(plans, (row) => row.monthly_budget_myr);
                  const decision = planningState.plan?.channels.find((item) => item.channel === channel);
                  const action = decision?.action ?? (plans.length ? plans[0].action : "belum dinilai");
                  const recommendedBudget = decision?.recommendedMonthlyBudgetMyr ?? persistedBudget;
                  const budgetMode = decision && !decision.budgetCanBeAutomated ? " perlu tindakan manual" : "";
                  return (
                    <tr key={channel}>
                      <td>{channelLabels[channel]}{channel === "meta_ads" && <small>Facebook/Instagram termasuk</small>}</td>
                      <td>{formatMyr(spend)}</td>
                      <td>{qualifiedLeads}</td>
                      <td>{cpl === null ? "—" : formatMyr(cpl)}</td>
                      <td>{cps === null ? "—" : formatMyr(cps)}</td>
                      <td>{formatMyr(recommendedBudget)}<small>cadangan cap bulanan</small></td>
                      <td><span className={`plan-status status-${action}`}>{action}{budgetMode}</span><small>{decision?.reason ?? "Belum ada data"}</small></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="recent-card geo-card">
        <div className="section-heading">
          <div><p className="eyebrow">GEO TARGETING</p><h2>Prestasi mengikut negeri</h2></div>
          <span className="lead-count">{coveredStates.length} negeri liputan</span>
        </div>
        <div className="channel-table-wrap">
          <table className="channel-table">
            <thead><tr><th>Negeri</th><th>Lead berkualiti</th><th>CPA lead</th><th>Keputusan</th></tr></thead>
            <tbody>
              {geoRankings.map((item) => (
                <tr key={item.state}>
                  <td>{item.state}</td>
                  <td>{item.qualifiedLeadCount}</td>
                  <td>{item.costPerQualifiedLeadMyr === null ? "—" : formatMyr(item.costPerQualifiedLeadMyr)}</td>
                  <td><span className={`plan-status status-${item.action}`}>{item.action}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {channelMetrics.every((row) => row.state === "ALL") && (
          <p className="planner-preview-note">Pecahan negeri muncul selepas connector membekalkan lokasi lead yang disahkan.</p>
        )}
      </section>

      <section className="recent-card recent-leads-card">
        <div className="section-heading">
          <div><p className="eyebrow">LEAD DARIPADA CONNECTOR</p><h2>Lead terbaru</h2></div>
          <span className="lead-count">{leads.length} terkini</span>
        </div>
        {leads.length === 0 ? (
          <div className="empty-state"><span aria-hidden="true">⌁</span><p>Belum ada lead masuk.</p><small>Import akan bermula selepas connector lead-form rasmi disambungkan.</small></div>
        ) : (
          <div className="lead-list">
            {leads.map((lead) => (
              <article className="lead-row" key={lead.id}>
                <div className="lead-avatar">{lead.name.trim().charAt(0).toUpperCase()}</div>
                <div className="lead-details">
                  <strong>{lead.name}</strong>
                  <span>{lead.whatsapp} · {lead.state} · {sourceLabels[lead.source_channel]}</span>
                  <small>{formatDate(lead.created_at)} · {lead.screening_status === "pending" ? "Menunggu semakan" : lead.screening_status === "genuine" ? "Berkualiti" : "Tidak berkualiti"}{lead.screening_reason ? ` · ${lead.screening_reason}` : ""}</small>
                </div>
                {lead.sold_at ? (
                  <span className="sold-badge">Sale ✓</span>
                ) : (
                  <button className="mark-sold-button" disabled={workingLeadId === lead.id} onClick={() => void markAsSold(lead.id)} type="button">
                    {workingLeadId === lead.id ? "..." : "Tanda sale"}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
