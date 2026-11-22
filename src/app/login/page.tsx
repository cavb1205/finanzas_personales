"use client";

import { useState } from "react";
import { FiActivity, FiArrowRight, FiEye, FiEyeOff, FiLock, FiShield } from "react-icons/fi";
import { cn } from "@/lib/utils";

function safeRedirectTarget() {
  const from = new URLSearchParams(window.location.search).get("from");
  return from && from.startsWith("/") && !from.startsWith("//") ? from : "/";
}

export default function LoginPage() {
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error || "La clave no coincide. Intenta nuevamente.");
        return;
      }

      window.location.assign(safeRedirectTarget());
    } catch {
      setError("No pudimos conectar con MiCaja. Revisa tu conexión e intenta otra vez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
      <div className="pointer-events-none absolute -left-32 -top-40 h-[32rem] w-[32rem] rounded-full bg-emerald-400/12 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-40 h-[34rem] w-[34rem] rounded-full bg-sky-400/10 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(rgba(255,255,255,.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.35)_1px,transparent_1px)] [background-size:48px_48px]" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-7xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden flex-col justify-between px-10 py-10 lg:flex xl:px-16">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/20">
              <FiActivity size={20} strokeWidth={2.5} aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold tracking-tight">MiCaja</p>
              <p className="text-[0.65rem] font-medium uppercase tracking-[0.18em] text-slate-500">Control financiero</p>
            </div>
          </div>

          <div className="max-w-xl pb-10">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">Tu centro de control</p>
            <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-0.04em] text-white xl:text-6xl">Tu dinero, en una sola vista.</h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-400">Caja diaria, saldos para prestar, inversiones y compromisos organizados sin mezclar países ni monedas.</p>
            <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                <FiShield className="mb-5 text-emerald-300" size={18} aria-hidden="true" />
                <p className="text-sm font-semibold">Sesión privada</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Acceso protegido para tus datos.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                <FiActivity className="mb-5 text-sky-300" size={18} aria-hidden="true" />
                <p className="text-sm font-semibold">Vista clara</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Decisiones rápidas desde cualquier dispositivo.</p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600">MiCaja · Finanzas personales multi-país</p>
        </section>

        <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-7 flex items-center gap-3 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
                <FiActivity size={17} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <div>
                <p className="font-bold tracking-tight">MiCaja</p>
                <p className="text-[0.62rem] uppercase tracking-[0.16em] text-slate-500">Control financiero</p>
              </div>
            </div>

            <div className="rounded-[1.75rem] border border-white/10 bg-slate-900/80 p-6 shadow-2xl shadow-black/25 backdrop-blur-xl sm:p-8">
              <div className="mb-8">
                <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                  <FiLock size={12} aria-hidden="true" /> Acceso privado
                </span>
                <h2 className="text-2xl font-semibold tracking-tight">Bienvenido de vuelta</h2>
                <p className="mt-2 text-sm leading-6 text-slate-400">Ingresa tu clave para abrir tu centro financiero.</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="access-key" className="mb-2 block text-sm font-medium text-slate-200">Clave de acceso</label>
                  <div className="relative">
                    <FiLock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} aria-hidden="true" />
                    <input
                      id="access-key"
                      name="access-key"
                      type={showToken ? "text" : "password"}
                      value={token}
                      onChange={(event) => setToken(event.target.value)}
                      autoFocus
                      autoComplete="current-password"
                      spellCheck={false}
                      required
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? "login-error" : "login-help"}
                      placeholder="Escribe tu clave privada"
                      className={cn(
                        "h-12 w-full rounded-xl border border-white/10 bg-slate-950/70 pl-10 pr-12 text-sm text-white outline-none transition-colors placeholder:text-slate-600 focus:border-emerald-300/60 focus:ring-3 focus:ring-emerald-300/10",
                        error && "border-rose-400/60 focus:border-rose-300/70 focus:ring-rose-300/10",
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((visible) => !visible)}
                      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/10 hover:text-slate-200"
                      aria-label={showToken ? "Ocultar clave" : "Mostrar clave"}
                    >
                      {showToken ? <FiEyeOff size={16} aria-hidden="true" /> : <FiEye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                  <p id="login-help" className="mt-2 text-xs leading-5 text-slate-500">La clave no se guarda en el navegador.</p>
                </div>

                {error && <p id="login-error" role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/10 px-3 py-2.5 text-sm leading-5 text-rose-200">{error}</p>}

                <button
                  type="submit"
                  disabled={loading || !token.trim()}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/25 transition-all hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-300/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Verificando…" : "Entrar a MiCaja"}
                  {!loading && <FiArrowRight size={17} aria-hidden="true" />}
                </button>
              </form>

              <div className="mt-7 flex items-center justify-center gap-2 border-t border-white/10 pt-5 text-[0.68rem] text-slate-600">
                <FiShield size={12} aria-hidden="true" /> Sesión segura · acceso solo personal
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
