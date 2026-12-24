/* Una semana bastó · Lector editorial interactivo (v4) */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const poco = matchMedia("(prefers-reduced-motion: reduce)");
  const body = document.body;
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const leer = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  const pliegos = $$(".pliego");
  const portada = $("#portada");
  const hoja = $("#hoja");
  const barraSeccion = $(".barra-seccion");
  const barraFolio = $(".barra-folio");
  const barraAvance = $(".barra-progreso span");
  const botonesHoja = $$(".hoja li button");
  const metaTheme = $('meta[name="theme-color"]');

  let pliegoActual = null;
  let contadorAnimado = false;

  /* ---------- Registro discreto de secretos descubiertos (10) ---------- */

  const CATALOGO_SECRETOS = [
    { id: "portada-17", pista: "Portada · Toca cada día del 10 al 17" },
    { id: "exlibris", pista: "Dedicatoria · Toca el sello Ex libris de la vaquita" },
    { id: "corazon-cap1", pista: "Cap. I · Toca la escena para dibujar el corazón" },
    { id: "lirios-cap2", pista: "Cap. II · Toca el botón de lirios al final del capítulo" },
    { id: "piedra-playa", pista: "Cap. III · Toca la piedra en la orilla de la playa" },
    { id: "minecraft-bosque", pista: "Cap. III · Enciende las luces de la casita en el bosque" },
    { id: "abrazo-oceano", pista: "Cap. IV · Pulsa “Cruzar el océano” en el mapa" },
    { id: "nota-te-amo", pista: "Cap. V · Abre la nota al margen en “Lo que me guardé”" },
    { id: "vaquita-musica", pista: "Cap. VI · Toca la vaquita que pasea" },
    { id: "ventana-cap7", pista: "Cap. VII · Toca la ventana para ver el amanecer" },
  ];

  const descubiertos = new Set();
  try {
    const raw = JSON.parse(leer("secretos_v4") || "[]");
    if (Array.isArray(raw)) raw.forEach(id => {
      if (CATALOGO_SECRETOS.some(s => s.id === id)) descubiertos.add(id);
    });
  } catch (e) {}

  const toast = $("#secreto-toast");
  const toastTexto = $("#secreto-toast-texto");
  let timerToast = 0;

  function actualizarSecretosUI() {
    const total = CATALOGO_SECRETOS.length;
    const n = descubiertos.size;

    $$("[data-secretos-conteo]").forEach(el => {
      el.textContent = `${n} / ${total}`;
    });

    const puntos = $("#secretos-puntos");
    if (puntos) {
      puntos.innerHTML = CATALOGO_SECRETOS
        .map(s => `<span class="${descubiertos.has(s.id) ? "hallado" : ""}" title="${s.pista}"></span>`)
        .join("");
    }

    const lista = $("#secretos-lista");
    if (lista) {
      lista.innerHTML = CATALOGO_SECRETOS
        .map(s => {
          const ok = descubiertos.has(s.id);
          return `<li class="${ok ? "hallado" : ""}"><span>${s.pista}</span><span class="marca">${ok ? "✓" : "·"}</span></li>`;
        })
        .join("");
    }

    const premio = $("#secretos-premio");
    if (premio) premio.hidden = n < total;
  }

  function marcarSecreto(id, etiqueta) {
    if (descubiertos.has(id)) return;
    descubiertos.add(id);
    guardar("secretos_v4", JSON.stringify([...descubiertos]));
    actualizarSecretosUI();

    if (toast && toastTexto) {
      toastTexto.textContent = etiqueta
        ? `Detalle ${descubiertos.size}/${CATALOGO_SECRETOS.length} · ${etiqueta}`
        : `Detalle descubierto · ${descubiertos.size} de ${CATALOGO_SECRETOS.length}`;
      toast.classList.add("visible");
      clearTimeout(timerToast);
      timerToast = setTimeout(() => toast.classList.remove("visible"), 3200);
    }
  }

  const btnPistas = $("#secretos-pistas-btn");
  const listaSecretos = $("#secretos-lista");
  if (btnPistas && listaSecretos) {
    btnPistas.addEventListener("click", () => {
      const abrir = listaSecretos.hidden;
      listaSecretos.hidden = !abrir;
      btnPistas.textContent = abrir ? "Ocultar pistas" : "Ver pistas";
    });
  }

  /* ---------- Tema (Noche por defecto / Día) ---------- */

  const botonesTema = $$(".temas button");
  function aplicarTema(tema) {
    const t = tema === "dia" ? "dia" : "noche";
    document.documentElement.dataset.tema = t;
    guardar("tema", t);
    botonesTema.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tema === t)));
    if (metaTheme) metaTheme.setAttribute("content", t === "dia" ? "#faf7f0" : "#0d1914");
  }

  botonesTema.forEach(b => b.addEventListener("click", () => aplicarTema(b.dataset.tema)));
  const btnTemaBarra = $(".btn-tema");
  if (btnTemaBarra) {
    btnTemaBarra.addEventListener("click", () => {
      const actual = document.documentElement.dataset.tema || "noche";
      aplicarTema(actual === "dia" ? "noche" : "dia");
    });
  }
  aplicarTema(leer("tema") || "noche");

  /* ---------- Revelar elementos al leer ---------- */

  const observador = new IntersectionObserver(entradas => {
    let n = 0;
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      e.target.style.setProperty("--retraso", `${Math.min(n, 5) * .07}s`);
      e.target.classList.add("visible");
      observador.unobserve(e.target);
      n++;
      if (e.target.classList.contains("contador")) animarContador();
    }
  }, { rootMargin: "0px 0px -6% 0px", threshold: .08 });

  function observarPliego(pliego) {
    $$(".revelar", pliego).forEach(el => {
      if (!el.classList.contains("visible")) observador.observe(el);
    });
  }

  /* ---------- Navegación por pliegos con transición direccional ---------- */

  function mostrarPliego(id, { guardarPos = true, actualizarHash = true } = {}) {
    const destino = pliegos.find(p => p.id === id) || pliegos[0];
    if (!destino) return;

    const idxPrev = pliegoActual ? pliegos.indexOf(pliegoActual) : -1;
    const idxDest = pliegos.indexOf(destino);
    const claseDir = idxPrev === -1 ? "" : (idxDest > idxPrev ? "dir-sig" : "dir-ant");

    pliegos.forEach(p => {
      const es = p === destino;
      p.classList.remove("dir-sig", "dir-ant");
      p.classList.toggle("activo", es);
      if (es && claseDir) p.classList.add(claseDir);
      p.setAttribute("aria-hidden", String(!es));
    });

    pliegoActual = destino;

    if (barraSeccion) barraSeccion.textContent = destino.dataset.titulo || "Una semana bastó";
    if (barraFolio) barraFolio.textContent = destino.dataset.folio || `${idxDest + 1} / ${pliegos.length}`;

    botonesHoja.forEach(b => b.classList.toggle("aqui", b.dataset.ir === destino.id));

    if (guardarPos && destino.id !== "indice") guardar("pliego", destino.id);
    if (actualizarHash) {
      try { history.replaceState(null, "", `#${destino.id}`); } catch (e) {}
    }

    body.classList.remove("bajando");
    scrollTo({ top: 0, behavior: "instant" });
    actualizarProgreso();
    observarPliego(destino);

    if (destino.id === "ultima") {
      setTimeout(() => animarContador(), 220);
    }
  }

  function irRelativo(delta) {
    if (!pliegoActual) return;
    const i = pliegos.indexOf(pliegoActual) + delta;
    if (i >= 0 && i < pliegos.length) mostrarPliego(pliegos[i].id);
  }

  document.addEventListener("click", e => {
    const btn = e.target.closest("[data-ir]");
    if (!btn) return;
    const destino = btn.dataset.ir;
    cerrarHoja();
    if (!portada.hidden) {
      abrirLibro(destino);
    } else {
      mostrarPliego(destino);
    }
  });

  addEventListener("keydown", e => {
    if (e.key === "Escape") {
      cerrarHoja();
      cerrarVisor();
      return;
    }
    if (!portada.hidden || !hoja.hidden || !visor.hidden) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight") irRelativo(1);
    if (e.key === "ArrowLeft") irRelativo(-1);
  });

  /* ---------- Barra de progreso ---------- */

  let pendiente = false;
  let scrollAnterior = scrollY;

  function actualizarProgreso() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const avance = max > 20 ? Math.min(1, Math.max(0, scrollY / max)) : 1;
    if (barraAvance) barraAvance.style.setProperty("--avance", avance);
  }

  addEventListener("scroll", () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      actualizarProgreso();
      const max = document.documentElement.scrollHeight - innerHeight;
      const d = scrollY - scrollAnterior;
      if (Math.abs(d) > 8) {
        body.classList.toggle("bajando", d > 0 && scrollY > 110 && scrollY < max - 60);
        scrollAnterior = scrollY;
      }
      pendiente = false;
    });
  }, { passive: true });

  /* ---------- #1 Portada · Días 10 → 17 ---------- */

  const FRASES_SEMANA = {
    "10": "10 feb · El primer mensaje por privado (un día después de equivocarme de número).",
    "11": "11 feb · Platicando de tonterías, conociéndonos poco a poco.",
    "12": "12 feb · Desvelándome sin darme cuenta, solo por seguir hablando contigo.",
    "13": "13 feb · Sonriendo con tus mensajes, ansioso por mandarte los míos.",
    "14": "14 feb · Todo saliendo tan natural, sin tener que fingir nada.",
    "15": "15 feb · Ligándonos un poquito.",
    "16": "16 feb · Sabiendo que tu manera de ser ya me tenía atrapado.",
    "17": "17 feb · Los dos entendimos que ya éramos novios.",
  };

  const ecoSemana = $("#semana-eco");
  const botonesDia = $$(".dia-btn", portada);
  botonesDia.forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      portada.classList.add("ya");
      botonesDia.forEach(b => b.classList.remove("seleccionado"));
      btn.classList.add("seleccionado");
      const d = btn.dataset.dia;
      if (ecoSemana && FRASES_SEMANA[d]) {
        ecoSemana.classList.remove("visible");
        requestAnimationFrame(() => {
          ecoSemana.textContent = FRASES_SEMANA[d];
          ecoSemana.classList.add("visible");
        });
      }
      if (d === "17") {
        btn.classList.remove("pulso");
        void btn.offsetWidth;
        btn.classList.add("pulso");
        marcarSecreto("portada-17", "17 de febrero");
      }
    });
  });

  const btnAbrir = $(".btn-abrir", portada);
  const btnContinuar = $(".btn-continuar", portada);

  function prepararContinuar() {
    const guardado = leer("pliego");
    const destino = guardado && pliegos.find(p => p.id === guardado);
    if (!btnContinuar) return;
    if (destino && destino.id !== "dedicatoria") {
      btnContinuar.textContent = `Continuar · ${destino.dataset.titulo}`;
      btnContinuar.dataset.ir = destino.id;
      btnContinuar.hidden = false;
    } else {
      btnContinuar.hidden = true;
    }
  }

  function abrirLibro(idInicial = "dedicatoria") {
    mostrarPliego(idInicial, { guardarPos: idInicial !== "dedicatoria" });
    body.classList.remove("cerrado");
    if (poco.matches) {
      portada.hidden = true;
      return;
    }
    portada.classList.add("saliendo");
    setTimeout(() => {
      portada.hidden = true;
      portada.classList.remove("saliendo");
    }, 820);
  }

  if (btnAbrir) {
    btnAbrir.addEventListener("click", e => {
      e.stopPropagation();
      abrirLibro("dedicatoria");
    });
  }
  portada.addEventListener("click", e => {
    if (!e.target.closest("button")) portada.classList.add("ya");
  });

  const btnVolverPortada = $(".volver-portada");
  if (btnVolverPortada) {
    btnVolverPortada.addEventListener("click", () => {
      cerrarHoja();
      prepararContinuar();
      portada.classList.add("ya");
      portada.hidden = false;
      body.classList.add("cerrado");
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    });
  }

  /* ---------- #2 Dedicatoria · Sello Ex Libris ---------- */

  const btnExLibris = $("#ex-libris-btn");
  const notaExLibris = $("#ex-libris-nota");
  if (btnExLibris && notaExLibris) {
    btnExLibris.addEventListener("click", () => {
      btnExLibris.classList.remove("sellado");
      void btnExLibris.offsetWidth;
      btnExLibris.classList.add("sellado");
      notaExLibris.classList.add("visible");
      marcarSecreto("exlibris", "Ex libris");
    });
  }

  /* ---------- #3 Cap. I · Corazón trazado en vivo ---------- */

  const postalCorazon = $("#postal-corazon");
  const escenaCorazon = $("#escena-corazon");
  const btnCorazon = $("#corazon-btn");
  const capCorazon = $("#corazon-caption");

  function alternarCorazon() {
    if (!postalCorazon) return;
    const on = postalCorazon.classList.toggle("activa");
    if (on) {
      if (capCorazon) capCorazon.textContent = "Desde el 17 de febrero de 2021.";
      if (btnCorazon) btnCorazon.textContent = "Trazar otra vez";
      marcarSecreto("corazon-cap1", "Corazón");
    } else {
      if (capCorazon) capCorazon.textContent = "Toca para dibujar el corazón";
      if (btnCorazon) btnCorazon.textContent = "Dibujar";
    }
  }
  if (escenaCorazon) escenaCorazon.addEventListener("click", alternarCorazon);
  if (btnCorazon) btnCorazon.addEventListener("click", alternarCorazon);

  /* ---------- #4 Cap. II · Lluvia cálida de lirios y corazones ---------- */

  const LIRIO_SVG = `<svg viewBox="0 0 44 58" aria-hidden="true">
    <path d="M22 55 Q23 41 22 29" fill="none" stroke="#5b9a68" stroke-width="2" stroke-linecap="round"/>
    <path d="M22 44 C13 42 9 36 11 32 C16 33 20 38 22 43 Z" fill="#4f8b5d" fill-opacity=".85"/>
    <path d="M22 47 C30 45 35 39 33 35 C28 36 24 41 22 46 Z" fill="#63a670" fill-opacity=".85"/>
    <path d="M22 29 C13 24 9 13 15 6 C19 12 21 20 22 28 Z" fill="#f7f4ec" stroke="#d5dfd3" stroke-width=".7"/>
    <path d="M22 29 C31 24 35 13 29 6 C25 12 23 20 22 28 Z" fill="#f7f4ec" stroke="#d5dfd3" stroke-width=".7"/>
    <path d="M22 29 C17 19 18 8 22 3 C26 8 27 19 22 29 Z" fill="#ffffff" stroke="#dde6db" stroke-width=".7"/>
    <path d="M22 28 C12 27 6 21 8 15 C14 17 18 22 22 28 Z" fill="#edf3ea" fill-opacity=".95"/>
    <path d="M22 28 C32 27 38 21 36 15 C30 17 26 22 22 28 Z" fill="#edf3ea" fill-opacity=".95"/>
    <path d="M22 26 L19 15 M22 26 L22 13 M22 26 L25 15" stroke="#8fc48f" stroke-width="1" stroke-linecap="round"/>
    <circle cx="19" cy="14" r="1.4" fill="#f4cf57"/>
    <circle cx="22" cy="12" r="1.4" fill="#f4cf57"/>
    <circle cx="25" cy="14" r="1.4" fill="#f4cf57"/>
  </svg>`;

  const CORAZON_AMARILLO_SVG = `<svg viewBox="0 0 32 30" aria-hidden="true">
    <path d="M16 28 C7 21 2 16 2 9.5 C2 5 5.6 2 9.8 2 C12.8 2 14.8 3.8 16 6.2 C17.2 3.8 19.2 2 22.2 2 C26.4 2 30 5 30 9.5 C30 16 25 21 16 28 Z" fill="#f4cf57" fill-opacity=".88" stroke="#fce69d" stroke-width="1"/>
  </svg>`;

  const lluviaCapa = $("#lluvia-capa");
  const liriosCaja = $("#lirios-cierre");
  const liriosBtn = $("#lirios-btn");
  const liriosNota = $("#lirios-nota");

  function lanzarLluviaLirios() {
    if (!liriosCaja) return;
    liriosCaja.classList.remove("activo");
    void liriosCaja.offsetWidth;
    liriosCaja.classList.add("activo");
    if (liriosNota) liriosNota.textContent = "Lirios y corazones para ti, mami.";
    if (liriosBtn) liriosBtn.textContent = "Soltar otra vez";
    marcarSecreto("lirios-cap2", "Lirios y corazones");

    if (!lluviaCapa || poco.matches) return;
    const total = 18;
    for (let i = 0; i < total; i++) {
      const esLirio = i % 2 === 0;
      const el = document.createElement("span");
      el.className = "particula-flota";
      el.innerHTML = esLirio ? LIRIO_SVG : CORAZON_AMARILLO_SVG;

      const x = 6 + Math.random() * 88;
      const dur = 3.6 + Math.random() * 2.2;
      const del = Math.random() * 1.15;
      const drift = (Math.random() - .5) * 70;
      const rot0 = (Math.random() - .5) * 26;
      const rot1 = rot0 + (Math.random() - .5) * 32;
      const tam = esLirio ? (28 + Math.random() * 14) : (16 + Math.random() * 10);

      el.style.setProperty("--x", `${x.toFixed(1)}%`);
      el.style.setProperty("--dur", `${dur.toFixed(2)}s`);
      el.style.setProperty("--del", `${del.toFixed(2)}s`);
      el.style.setProperty("--drift", `${drift.toFixed(0)}px`);
      el.style.setProperty("--rot0", `${rot0.toFixed(0)}deg`);
      el.style.setProperty("--rot1", `${rot1.toFixed(0)}deg`);
      el.style.setProperty("--tam", `${tam.toFixed(0)}px`);

      lluviaCapa.appendChild(el);
      setTimeout(() => el.remove(), (dur + del + 0.3) * 1000);
    }
  }
  if (liriosBtn) liriosBtn.addEventListener("click", lanzarLluviaLirios);

  /* ---------- #5 Cap. III · La piedra en la playa (H + D) ---------- */

  const postalPlaya = $("#postal-playa");
  const escenaPlaya = $("#escena-playa");
  const btnPiedra = $("#postal-btn");
  const capPiedra = $("#postal-caption");

  function grabarPiedra() {
    if (!postalPlaya) return;
    const ya = postalPlaya.classList.toggle("activa");
    if (ya) {
      if (capPiedra) capPiedra.textContent = "H + D · “Se queda tatuado, aunque sea en una piedra.”";
      if (btnPiedra) btnPiedra.textContent = "Ver sin grabar";
      marcarSecreto("piedra-playa", "Piedra H + D");
    } else {
      if (capPiedra) capPiedra.textContent = "Toca la piedra en la orilla";
      if (btnPiedra) btnPiedra.textContent = "Grabar iniciales";
    }
  }
  if (escenaPlaya) escenaPlaya.addEventListener("click", grabarPiedra);
  if (btnPiedra) btnPiedra.addEventListener("click", grabarPiedra);

  /* ---------- #6 Cap. III · Casita Minecraft en bioma de bosque ---------- */

  const postalMc = $("#postal-minecraft");
  const escenaMc = $("#escena-minecraft");
  const btnMc = $("#minecraft-btn");
  const capMc = $("#minecraft-caption");

  function alternarMinecraft() {
    if (!postalMc) return;
    const on = postalMc.classList.toggle("activa");
    if (on) {
      if (capMc) capMc.textContent = "Nuestra casita en el bosque, con sus luces y sus gatitos.";
      if (btnMc) btnMc.textContent = "Apagar luces";
      marcarSecreto("minecraft-bosque", "Casita en el bosque");
    } else {
      if (capMc) capMc.textContent = "Toca la casita para encender las luces";
      if (btnMc) btnMc.textContent = "Encender luces";
    }
  }
  if (escenaMc) escenaMc.addEventListener("click", alternarMinecraft);
  if (btnMc) btnMc.addEventListener("click", alternarMinecraft);

  /* ---------- #7 Cap. IV · Relojes en vivo + Cruzar el océano ---------- */

  const horaQro = $("#hora-qro");
  const horaBcn = $("#hora-bcn");
  function actualizarRelojes() {
    if (!horaQro || !horaBcn) return;
    const ahora = new Date();
    try {
      const fmtQro = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false });
      const fmtBcn = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false });
      horaQro.textContent = fmtQro.format(ahora);
      horaBcn.textContent = fmtBcn.format(ahora);
    } catch (e) {
      horaQro.textContent = "México";
      horaBcn.textContent = "España";
    }
  }
  actualizarRelojes();
  setInterval(actualizarRelojes, 30000);

  const panelDist = $("#distancia-panel");
  const btnAbrazo = $("#btn-abrazo");
  const arcoPath = $("#arco-vivo");
  const viajero = $("#viajero-luz");
  const pulsoBcn = $("#pulso-bcn");
  const ecoDist = $("#distancia-eco");
  let animandoAbrazo = false;

  if (btnAbrazo && arcoPath && viajero && panelDist) {
    btnAbrazo.addEventListener("click", () => {
      if (animandoAbrazo) return;
      animandoAbrazo = true;
      marcarSecreto("abrazo-oceano", "9,340 km");

      if (poco.matches) {
        panelDist.classList.add("enviado");
        if (ecoDist) ecoDist.textContent = "Un abrazo acaba de llegar de Querétaro hasta Barcelona.";
        animandoAbrazo = false;
        return;
      }

      const len = arcoPath.getTotalLength();
      const inicio = performance.now();
      const dura = 1550;
      viajero.classList.add("viajando");
      if (ecoDist) ecoDist.textContent = "Cruzando el océano…";

      const paso = t => {
        const k = Math.min(1, (t - inicio) / dura);
        const ease = 1 - Math.pow(1 - k, 3);
        const pt = arcoPath.getPointAtLength(len * ease);
        viajero.setAttribute("cx", pt.x.toFixed(1));
        viajero.setAttribute("cy", pt.y.toFixed(1));
        if (k < 1) {
          requestAnimationFrame(paso);
        } else {
          viajero.classList.remove("viajando");
          panelDist.classList.add("enviado");
          if (pulsoBcn) {
            pulsoBcn.classList.remove("activo");
            void pulsoBcn.getBoundingClientRect();
            pulsoBcn.classList.add("activo");
          }
          if (ecoDist) ecoDist.textContent = "Llegó a Barcelona · para ti es otra hora, pero aquí sigo pensando en ti.";
          animandoAbrazo = false;
        }
      };
      requestAnimationFrame(paso);
    });
  }

  /* ---------- #8 Cap. V · Nota al margen ---------- */

  const notaMargen = $("#nota-margen");
  const notaMargenBtn = $("#nota-margen-btn");
  const notaMargenEstado = $("#nota-margen-estado");
  if (notaMargen && notaMargenBtn) {
    notaMargenBtn.addEventListener("click", () => {
      const abierta = notaMargen.classList.toggle("abierta");
      notaMargenBtn.setAttribute("aria-expanded", String(abierta));
      if (notaMargenEstado) notaMargenEstado.textContent = abierta ? "Cerrar" : "Abrir";
      if (abierta) marcarSecreto("nota-te-amo", "Nota al margen");
    });
  }

  /* ---------- #9 Cap. VI · Pasarela de la vaquita musical ---------- */

  const pasarela = $("#pasarela-vaca");
  const pistaVaca = $("#pasarela-pista");
  const vacaCamina = $("#vaca-caminante");
  const vacaWrap = $(".vaca-cuerpo-wrap", vacaCamina || document);
  const pasarelaTxt = $("#pasarela-texto");
  let timerSaltoVaca = 0;

  if (pistaVaca && vacaCamina) {
    pistaVaca.addEventListener("click", () => {
      if (pasarela) pasarela.classList.add("activa");
      vacaCamina.classList.remove("saltando");
      void vacaCamina.offsetWidth;
      vacaCamina.classList.add("saltando");
      clearTimeout(timerSaltoVaca);
      timerSaltoVaca = setTimeout(() => vacaCamina.classList.remove("saltando"), 700);

      if (vacaWrap && !poco.matches) {
        const simbolos = ["♪", "♫", "♪", "♫"];
        const deltas = [[-18, -32], [16, -38], [-4, -44], [24, -26]];
        simbolos.forEach((sym, i) => {
          const sp = document.createElement("span");
          sp.className = "nota-burst";
          sp.textContent = sym;
          sp.style.setProperty("--dx", `${deltas[i][0]}px`);
          sp.style.setProperty("--dy", `${deltas[i][1]}px`);
          vacaWrap.appendChild(sp);
          setTimeout(() => sp.remove(), 1000);
        });
      }

      if (pasarelaTxt) pasarelaTxt.textContent = "Muu ♪ · la vaquita también está escuchando contigo.";
      marcarSecreto("vaquita-musica", "Vaquita musical");
    });
  }

  /* ---------- #10 Cap. VII · La ventana de un día normal ---------- */

  const postalVentana = $("#postal-ventana");
  const escenaVentana = $("#escena-ventana");
  const btnVentana = $("#ventana-btn");
  const capVentana = $("#ventana-caption");

  function alternarVentana() {
    if (!postalVentana) return;
    const dia = postalVentana.classList.toggle("activa");
    if (dia) {
      if (capVentana) capVentana.textContent = "“Un día normal, si es contigo.”";
      if (btnVentana) btnVentana.textContent = "Volver a la noche";
      marcarSecreto("ventana-cap7", "Amanecer en casa");
    } else {
      if (capVentana) capVentana.textContent = "Toca la ventana para ver amanecer";
      if (btnVentana) btnVentana.textContent = "Ver amanecer";
    }
  }
  if (escenaVentana) escenaVentana.addEventListener("click", alternarVentana);
  if (btnVentana) btnVentana.addEventListener("click", alternarVentana);

  /* ---------- Cajón del índice ---------- */

  const btnAbrirHoja = $(".btn-indice");
  const btnCentroHoja = $(".barra-centro");

  function abrirHoja() {
    hoja.hidden = false;
    if (btnAbrirHoja) btnAbrirHoja.setAttribute("aria-expanded", "true");
    const activo = $(".hoja button.aqui") || $(".hoja li button");
    if (activo) activo.focus({ preventScroll: true });
  }
  function cerrarHoja() {
    if (hoja.hidden) return;
    hoja.hidden = true;
    if (btnAbrirHoja) btnAbrirHoja.setAttribute("aria-expanded", "false");
  }

  if (btnAbrirHoja) btnAbrirHoja.addEventListener("click", abrirHoja);
  if (btnCentroHoja) btnCentroHoja.addEventListener("click", abrirHoja);
  $$("[data-cerrar-hoja]").forEach(el => el.addEventListener("click", cerrarHoja));

  /* ---------- Contador de días desde el 17-feb-2021 ---------- */

  const spanDias = $("[data-desde]");
  const spanDetalle = $(".tiempo-detalle");
  let totalDias = 0;

  if (spanDias) {
    const [a, m, d] = spanDias.dataset.desde.split("-").map(Number);
    const hoy = new Date();
    const inicioUTC = Date.UTC(a, m - 1, d);
    const hoyUTC = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    totalDias = Math.max(0, Math.floor((hoyUTC - inicioUTC) / 864e5));
    spanDias.textContent = totalDias.toLocaleString("es-MX");

    if (spanDetalle) {
      let anios = hoy.getFullYear() - a;
      let meses = hoy.getMonth() + 1 - m;
      if (hoy.getDate() < d) meses--;
      if (meses < 0) { anios--; meses += 12; }
      const pA = anios === 1 ? "1 año" : `${anios} años`;
      const pM = meses > 0 ? ` y ${meses} ${meses === 1 ? "mes" : "meses"}` : "";
      spanDetalle.textContent = `${pA}${pM} queriéndote`;
    }
  }

  function animarContador() {
    if (!spanDias || contadorAnimado || poco.matches) return;
    contadorAnimado = true;
    const inicio = performance.now();
    const dura = 1800;
    const paso = t => {
      const k = Math.min(1, (t - inicio) / dura);
      const val = Math.round(totalDias * (1 - Math.pow(1 - k, 4)));
      spanDias.textContent = val.toLocaleString("es-MX");
      if (k < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }

  /* ---------- La vaquita interactiva del colofón ---------- */

  const NOTAS_VAQUITA = [
    "Muu… (traducido: te extraño muchísimo, mami).",
    "Dato oficial: tu risa sigue siendo el sonido más bonito que he escuchado.",
    "Aquí guardo un abrazo larguísimo para el primer día que te vea.",
    "Recordatorio: eres completamente el amor de mi vida.",
    "Plan pendiente: unos tacos y volver a caminar por la playa, ahora a tu lado.",
    "T'estimo amb tota la meva ànima, Nana."
  ];

  const btnVaca = $("#vaquita-btn");
  const notaVaca = $("#vaquita-nota");
  const pistaVacaFinal = $("#vaquita-pista");
  const chispasVaca = $(".vaquita-chispas");
  let indiceVaca = -1;
  let timerFeliz = 0;

  if (btnVaca && notaVaca) {
    btnVaca.addEventListener("click", () => {
      indiceVaca = (indiceVaca + 1) % NOTAS_VAQUITA.length;

      btnVaca.classList.remove("feliz");
      void btnVaca.offsetWidth;
      btnVaca.classList.add("feliz");
      clearTimeout(timerFeliz);
      timerFeliz = setTimeout(() => btnVaca.classList.remove("feliz"), 1100);

      if (chispasVaca && !poco.matches) {
        chispasVaca.replaceChildren();
        const coords = [[-22, -32], [20, -36], [-8, -42]];
        for (const [dx, dy] of coords) {
          const s = document.createElement("span");
          s.className = "vaquita-chispa";
          s.style.setProperty("--dx", `${dx}px`);
          s.style.setProperty("--dy", `${dy}px`);
          chispasVaca.appendChild(s);
        }
      }

      notaVaca.classList.remove("visible");
      requestAnimationFrame(() => {
        notaVaca.textContent = NOTAS_VAQUITA[indiceVaca];
        notaVaca.classList.add("visible");
      });

      if (pistaVacaFinal) {
        pistaVacaFinal.textContent = `${indiceVaca + 1} / ${NOTAS_VAQUITA.length} · toca otra vez`;
      }
    });
  }

  /* ---------- Música (Vinilos + Tocadiscos persistente) ---------- */

  const toca = $(".tocadiscos");
  const marco = $(".marco", toca);
  let sonando = null;

  function cerrarMusica() {
    if (sonando) sonando.classList.remove("sonando");
    sonando = null;
    toca.classList.remove("abierto");
    body.classList.remove("con-musica");
    setTimeout(() => {
      if (!sonando) {
        marco.replaceChildren();
        toca.hidden = true;
      }
    }, 550);
  }

  function tocar(boton) {
    if (sonando === boton) return cerrarMusica();
    if (sonando) sonando.classList.remove("sonando");
    sonando = boton;
    boton.classList.add("sonando");
    $(".mini-vinilo img", toca).src = boton.dataset.img;
    $(".tocadiscos-texto .t", toca).textContent = boton.dataset.t;
    $(".tocadiscos-texto .a", toca).textContent = boton.dataset.a;

    const f = document.createElement("iframe");
    f.src = `https://open.spotify.com/embed/track/${boton.dataset.id}?utm_source=generator&theme=0`;
    f.title = boton.dataset.t;
    f.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    marco.replaceChildren(f);

    toca.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => toca.classList.add("abierto")));
    body.classList.add("con-musica");
  }

  $$(".disco").forEach(b => b.addEventListener("click", () => tocar(b)));
  const btnCerrarMusica = $(".cerrar-musica");
  if (btnCerrarMusica) btnCerrarMusica.addEventListener("click", cerrarMusica);

  /* ---------- Visor de fotos ---------- */

  const visor = $(".visor");
  function cerrarVisor() { if (visor) visor.hidden = true; }
  $$(".polaroid img").forEach(img => img.addEventListener("click", () => {
    $("img", visor).src = img.src;
    $("img", visor).alt = img.alt;
    visor.hidden = false;
  }));
  if (visor) visor.addEventListener("click", cerrarVisor);

  /* ---------- Arranque ---------- */

  actualizarSecretosUI();
  prepararContinuar();
  const hash = location.hash.slice(1);
  if (hash && pliegos.some(p => p.id === hash)) {
    portada.hidden = true;
    body.classList.remove("cerrado");
    mostrarPliego(hash, { guardarPos: false, actualizarHash: false });
  } else {
    mostrarPliego("dedicatoria", { guardarPos: false, actualizarHash: false });
  }
})();
