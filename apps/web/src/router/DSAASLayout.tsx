import { lazy, Suspense, useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

const ServicesPage = lazy(() => import("../Pages/ai-services/ServicePage"));
const DataAnalyticsPage = lazy(
  () => import("../Pages/analytics/DataAnalyticsPage"),
);
const CsvCorrectorPage = lazy(
  () => import("../Pages/csv-corrector/CsvCorrectorPageRedesign"),
);
const Dashboard = lazy(() => import("../Pages/Dashboard"));
const DataCleaningPage = lazy(
  () => import("../Pages/data-cleaning/DataCleaningPage"),
);
const DatasetsPage = lazy(() => import("../Pages/datasets/DatasetPage"));
const WorkspacePage = lazy(
  () => import("../Pages/machine-learning/MachineLearningWorkspace"),
);
const NLPWorkspacePage = lazy(() => import("../Pages/nlp/NLPWorkspace"));
const DeepLearningWorkspacePage = lazy(() => import("../Pages/deep-learning/DeepLearningWorkspace"));
const ComputerVisionWorkspacePage = lazy(() => import("../Pages/computer-vision/ComputerVisionWorkspace"));
const SettingsPage = lazy(() => import("../Pages/management/SettingPage"));
const TeamPage = lazy(() => import("../Pages/management/TeamPage"));
const ModelsPage = lazy(() => import("../Pages/models/ModelsPage"));
const PowerBIPage = lazy(() => import("../Pages/powerbi/PowerBIPage"));
const ReportsPage = lazy(() => import("../Pages/reports/ReportPage"));

import Sidebar from "../component/dashboard/Sidebar";
import Topbar from "../component/dashboard/Topbar";

type PageKey =
  | "Dashboard"
  | "Datasets"
  | "Data Cleaning"
  | "Analytics"
  | "Data Analytics"
  | "AI Services"
  | "ML Workspace"
  | "DL Workspace"
  | "NLP Workspace"
  | "Computer Vision Workspace"
  | "AI Workspace"
  | "Models"
  | "CSV Corrector"
  | "Reports"
  | "Team"
  | "Settings"
  | "Power BI";

type ServiceKey = "ML" | "DL" | "NLP" | "Computer Vision" | "AI";

const serviceInfo: Record<ServiceKey, { subtitle: string }> = {
  ML: { subtitle: "Machine Learning" },
  DL: { subtitle: "Deep Learning" },
  NLP: { subtitle: "Natural Language Processing" },
  "Computer Vision": { subtitle: "Computer Vision" },
  AI: { subtitle: "AI Playground" },
};

const routeToPage: Record<string, PageKey> = {
  "/dashboard": "Dashboard",
  "/home": "Dashboard",
  "/dataset": "Datasets",
  "/data-cleaning": "Data Cleaning",
  "/analytics": "Data Analytics",
  "/services": "AI Services",
  "/services/ml": "ML Workspace",
  "/models": "Models",
  "/csv-corrector": "CSV Corrector",
  "/report": "Reports",
  "/team": "Team",
  "/settings": "Settings",
  "/powerbi": "Power BI",
  "/data-analytics": "Data Analytics",
};

export default function DSSAASLayout() {
  const location = useLocation();

  const [page, setPage] = useState<PageKey>(
    routeToPage[location.pathname] ?? "Dashboard",
  );
  const [service, setService] = useState<ServiceKey>("ML");
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");

  const pageTitle = useMemo(
    () => (page.endsWith("Workspace") ? serviceInfo[service].subtitle : page),
    [page, service],
  );

  const openService = (key: ServiceKey) => {
    setService(key);
    setPage("AI Services");
  };

  const pageFallback = (
    <div className="flex min-h-[260px] items-center justify-center text-sm text-slate-400">
      Loading…
    </div>
  );

  const renderPage = () => {
    switch (page) {
      case "Dashboard":
        return <Dashboard setPage={setPage} />;

      case "Datasets":
        return <DatasetsPage />;

      case "Data Cleaning":
        return <DataCleaningPage />;

      case "Analytics":
      case "Data Analytics":
        return <DataAnalyticsPage />;

      case "AI Services":
        return <ServicesPage setPage={setPage} setService={openService} />;

      case "ML Workspace":
        return (
          <WorkspacePage service="ML" onBack={() => setPage("AI Services")} />
        );

      case "DL Workspace":
        return <DeepLearningWorkspacePage onBack={() => setPage("AI Services")} />;

      case "NLP Workspace":
        return <NLPWorkspacePage onBack={() => setPage("AI Services")} />;

      case "Computer Vision Workspace":
        return <ComputerVisionWorkspacePage onBack={() => setPage("AI Services")} />;

      case "AI Workspace":
        return (
          <WorkspacePage service="AI" onBack={() => setPage("AI Services")} />
        );

      case "Models":
        return <ModelsPage />;

      case "CSV Corrector":
        return <CsvCorrectorPage />;

      case "Reports":
        return <ReportsPage />;

      case "Team":
        return <TeamPage />;

      case "Settings":
        return <SettingsPage />;

      case "Power BI":
        return <PowerBIPage />;

      default:
        return <Dashboard setPage={setPage} />;
    }
  };

  return (
    <div className="dssa-app">
      <Sidebar
        page={page}
        setPage={setPage}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />

      <main className="app-main">
        <Topbar
          page={pageTitle}
          search={search}
          setSearch={setSearch}
          setPage={setPage}
        />

        <div className="page-content">
          <Suspense fallback={pageFallback}>{renderPage()}</Suspense>
          <Outlet />
        </div>

        <footer className="app-footer">
          <span>© 2026 DSSAAS</span>
          <span>All systems operational · UI preview with sample data</span>
        </footer>
      </main>
    </div>
  );
}
