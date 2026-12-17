import Link from "next/link";
import Dashboard from "@/components/dashboard";

export default function DashboardPage() {
  return (
    <main className="dashboard-shell">
      <header className="topbar dashboard-topbar">
        <Link className="brand" href="/">
          <span className="brand-mark">L</span>
          <span>
            <strong>Lubukduit</strong>
            <small>LEAD UNIFI</small>
          </span>
        </Link>
        <span className="eyebrow">PRIVATE LEAD OPERATIONS</span>
      </header>
      <Dashboard />
      <footer className="site-footer">
        <span>Lubukduit · Dashboard pemilik</span>
        <span>Data dipaparkan mengikut waktu Malaysia (MYT).</span>
      </footer>
    </main>
  );
}
