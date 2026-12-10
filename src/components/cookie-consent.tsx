import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Cookie, Settings2, X } from "lucide-react";

const CONSENT_KEY = "autodark_cookie_consent_v1";

type Consent = {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
  version: 1;
};

function readConsent(): Consent | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Consent>;
    if (parsed.version !== 1 || typeof parsed.analytics !== "boolean" || typeof parsed.marketing !== "boolean") return null;
    return {
      necessary: true,
      analytics: parsed.analytics,
      marketing: parsed.marketing,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      version: 1,
    };
  } catch {
    return null;
  }
}

function saveConsent(analytics: boolean, marketing: boolean) {
  const consent: Consent = {
    necessary: true,
    analytics,
    marketing,
    updatedAt: new Date().toISOString(),
    version: 1,
  };
  window.localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  window.dispatchEvent(new CustomEvent("autodark:consent-updated", { detail: consent }));
  return consent;
}

export function CookieConsent() {
  const [ready, setReady] = useState(false);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [open, setOpen] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const stored = readConsent();
    setConsent(stored);
    setAnalytics(stored?.analytics ?? false);
    setMarketing(stored?.marketing ?? false);
    setReady(true);
  }, []);

  function chooseAll() {
    const next = saveConsent(true, true);
    setConsent(next);
    setOpen(false);
    setCustomizing(false);
  }

  function rejectOptional() {
    const next = saveConsent(false, false);
    setConsent(next);
    setOpen(false);
    setCustomizing(false);
  }

  function saveChoices() {
    const next = saveConsent(analytics, marketing);
    setConsent(next);
    setOpen(false);
    setCustomizing(false);
  }

  if (!ready) return null;

  return (
    <>
      {consent && !open ? (
        <button
          type="button"
          className="cookie-settings-trigger"
          onClick={() => {
            setAnalytics(consent.analytics);
            setMarketing(consent.marketing);
            setCustomizing(true);
            setOpen(true);
          }}
          aria-label="Abrir configurações de cookies"
          title="Configurações de cookies"
        >
          <Cookie size={17} />
        </button>
      ) : null}

      {(!consent || open) && (
        <section className="cookie-consent" role="dialog" aria-modal="false" aria-labelledby="cookie-title">
          <div className="cookie-consent-header">
            <span className="cookie-consent-icon"><Cookie size={19} /></span>
            <div className="cookie-consent-heading">
              <h2 id="cookie-title">{customizing ? "Preferências de cookies" : "Sua privacidade importa"}</h2>
              <p>{customizing ? "Escolha quais categorias opcionais você permite." : "Usamos armazenamento essencial para manter sua sessão e proteger sua conta. Com sua autorização, também poderemos usar tecnologias opcionais."}</p>
            </div>
            {open && (
              <button type="button" className="cookie-consent-close" onClick={() => setOpen(false)} aria-label="Fechar configurações">
                <X size={18} />
              </button>
            )}
          </div>

          {customizing ? (
            <div className="cookie-preferences">
              <div className="cookie-preference-row">
                <div><strong>Essenciais</strong><small>Login, segurança e funcionamento da plataforma. Sempre ativos.</small></div>
                <span className="cookie-required"><Check size={13} /> Obrigatórios</span>
              </div>
              <label className="cookie-preference-row">
                <span><strong>Analíticos</strong><small>Ajudam a entender o uso e melhorar a AutoDark.</small></span>
                <input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} />
              </label>
              <label className="cookie-preference-row">
                <span><strong>Marketing</strong><small>Permitem medir campanhas e personalizar comunicações.</small></span>
                <input type="checkbox" checked={marketing} onChange={(event) => setMarketing(event.target.checked)} />
              </label>
            </div>
          ) : (
            <p className="cookie-consent-note">Você pode aceitar, rejeitar os opcionais ou personalizar sua escolha. Sua decisão fica salva neste navegador e pode ser alterada depois pelo ícone de cookie.</p>
          )}

          <div className="cookie-consent-actions">
            {customizing ? (
              <>
                <button type="button" className="cookie-button cookie-button-secondary" onClick={rejectOptional}>Rejeitar opcionais</button>
                <button type="button" className="cookie-button cookie-button-primary" onClick={saveChoices}>Salvar preferências</button>
              </>
            ) : (
              <>
                <button type="button" className="cookie-button cookie-button-secondary" onClick={() => setCustomizing(true)}><Settings2 size={14} /> Personalizar</button>
                <button type="button" className="cookie-button cookie-button-secondary" onClick={rejectOptional}>Rejeitar opcionais</button>
                <button type="button" className="cookie-button cookie-button-primary" onClick={chooseAll}>Aceitar todos</button>
              </>
            )}
          </div>
          <div className="cookie-consent-footer">
            <Link to="/privacy">Política de Privacidade</Link>
            <span>·</span>
            <Link to="/terms">Termos de Uso</Link>
          </div>
        </section>
      )}
    </>
  );
}
