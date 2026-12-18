import React from "react";
import { createRoot } from "react-dom/client";
import { Archive, RotateCw } from "lucide-react";
import { I18nProvider, useI18n } from "./i18n/I18nContext";
import App from "./App";
import "./styles.css";

function ErrorFallback() {
  const { t } = useI18n();
  return (
    <div className="fatal-error">
      <div className="fatal-error-card">
        <Archive size={32} />
        <h2>{t("errorTitle")}</h2>
        <p>{t("errorBody")}</p>
        <button className="primary-btn" onClick={() => window.location.reload()}>
          <RotateCw size={14} /> {t("restartApp")}
        </button>
      </div>
    </div>
  );
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error) {
    console.error("MediaVault render error:", error);
  }
  render() {
    if (this.state.hasError) return <ErrorFallback />;
    return this.props.children;
  }
}

createRoot(document.getElementById("root")).render(
  <I18nProvider>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </I18nProvider>
);
