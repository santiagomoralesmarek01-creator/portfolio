// La gota: nace en la "k" de Marek (donde termina la entrada), se estira y cae al ritmo del
// scroll. En cada proyecto cae sobre el título y lo llena de color desde el punto del impacto,
// y de la última letra de ese título nace la gota siguiente, hasta la Vitrina.
// Es un SVG fijo encima de la página, con un filtro "goo" que funde los círculos en un
// líquido. Con "reducir movimiento" no se carga (los títulos quedan como siempre).

const raiz = document.documentElement;
const SVG = "http://www.w3.org/2000/svg";

const titulos = [...document.querySelectorAll("article.caso .caso-titulo")];
const marek = document.querySelector(".hero-name em");

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// Pie de la última letra de un elemento (en coordenadas del documento): la base de la letra,
// un poco antes de su borde derecho. Sirve para la "k" de Marek y para cada título.
const lienzoMedir = document.createElement("canvas").getContext("2d");
export function pieDeLetra(el) {
  const caminante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let texto = null;
  while (caminante.nextNode()) if (caminante.currentNode.textContent.trim()) texto = caminante.currentNode;
  if (!texto) return null;
  const fin = texto.textContent.trimEnd().length;
  const rango = document.createRange();
  rango.setStart(texto, fin - 1);
  rango.setEnd(texto, fin);
  const caja = rango.getBoundingClientRect();
  // Si el texto se está animando (GSAP lo mueve), se descuenta ese corrimiento: interesa
  // dónde queda la letra al final.
  let dx = 0;
  let dy = 0;
  for (let n = texto.parentElement; n && n !== el.parentElement; n = n.parentElement) {
    const t = getComputedStyle(n).transform;
    if (t && t !== "none") {
      const m = new DOMMatrixReadOnly(t);
      dx += m.m41;
      dy += m.m42;
    }
  }
  const estilo = getComputedStyle(texto.parentElement);
  lienzoMedir.font = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  const m = lienzoMedir.measureText(texto.textContent[fin - 1]);
  const ascenso = m.fontBoundingBoxAscent ?? parseFloat(estilo.fontSize) * 0.8;
  return {
    x: caja.left - dx + caja.width * 0.62 + scrollX,
    y: caja.top - dy + ascenso + scrollY,
    tam: parseFloat(estilo.fontSize),
  };
}

// Radio de la gota según el tamaño de la "k".
export function radioGota() {
  const tam = marek ? parseFloat(getComputedStyle(marek).fontSize) : 120;
  return limitar(tam * 0.065, 6, 13);
}

function iniciar() {
  if (!marek || !titulos.length) return;
  raiz.classList.add("gota-activa");

  // Capa SVG con el filtro que funde las formas en un líquido.
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "gota-capa");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <defs>
      <filter id="gota-goo" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b" />
        <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g" />
        <feComposite in="SourceGraphic" in2="g" operator="atop" />
      </filter>
    </defs>
    <g class="gota-liquido" filter="url(#gota-goo)">
      <circle class="gota-origen" r="0" />
      <circle class="gota-cuello" r="0" />
      <circle class="gota-cuello2" r="0" />
      <ellipse class="gota-cuerpo" rx="0" ry="0" />
      <circle class="gota-resto" r="0" />
      <circle class="gota-resto2" r="0" />
    </g>
    <g class="gota-salpicadura"></g>`;
  document.body.append(svg);
  const liquido = svg.querySelector(".gota-liquido");
  const origen = svg.querySelector(".gota-origen");
  const cuello = svg.querySelector(".gota-cuello");
  const cuello2 = svg.querySelector(".gota-cuello2");
  const cuerpo = svg.querySelector(".gota-cuerpo");
  const resto = svg.querySelector(".gota-resto");
  const resto2 = svg.querySelector(".gota-resto2");
  const salpicadura = svg.querySelector(".gota-salpicadura");

  // Colores: el de la "k" y el de cada proyecto (cambian con el tema).
  const muestra = document.createElement("span");
  muestra.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  document.body.append(muestra);
  const colorDe = (el) => {
    muestra.style.color = el ? getComputedStyle(el).getPropertyValue("--acento") || "var(--hi)" : "var(--hi)";
    if (!el) muestra.style.color = "var(--hi)";
    return getComputedStyle(muestra).color.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  };
  let colores = [];
  const leerColores = () => {
    colores = [colorDe(null), ...titulos.map((t) => colorDe(t.closest(".caso")))];
  };
  const mezcla = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(",")})`;

  // Tramos: de cada origen (k de Marek, última letra de cada título) al título siguiente.
  let tramos = [];
  let r = 8;
  function medir() {
    r = radioGota();
    const origenes = [pieDeLetra(marek), ...titulos.map(pieDeLetra)];
    tramos = titulos.map((t, i) => {
      const caja = t.getBoundingClientRect();
      const tam = parseFloat(getComputedStyle(t).fontSize);
      return {
        desde: origenes[i],
        // Cae sobre la primera letra, arriba de la línea de las mayúsculas.
        hasta: { x: caja.left + scrollX + tam * 0.32, y: caja.top + scrollY + tam * 0.22 },
        titulo: t,
        i,
      };
    });
    leerColores();
    pedir();
  }

  // Llenar un título de color desde el punto del impacto.
  const llenos = new Set();
  function llenar(tramo, animado) {
    const t = tramo.titulo;
    if (llenos.has(t)) return;
    llenos.add(t);
    const caja = t.getBoundingClientRect();
    const gx = tramo.hasta.x - scrollX - caja.left;
    const gy = tramo.hasta.y - scrollY - caja.top;
    t.style.setProperty("--gx", `${gx}px`);
    t.style.setProperty("--gy", `${gy}px`);
    const total = Math.hypot(Math.max(gx, caja.width - gx), Math.max(gy, caja.height - gy)) + 20;
    if (!animado) {
      t.style.setProperty("--gr", `${total}px`);
      t.classList.add("gota-llena");
      return;
    }
    const inicio = performance.now();
    const paso = (ahora) => {
      const p = limitar((ahora - inicio) / 950);
      t.style.setProperty("--gr", `${total * (1 - (1 - p) ** 3)}px`);
      if (p < 1) requestAnimationFrame(paso);
      else t.classList.add("gota-llena");
    };
    requestAnimationFrame(paso);
    salpicar(tramo.hasta.x - scrollX, tramo.hasta.y - scrollY, colores[tramo.i + 1]);
  }

  // Gotitas que saltan al caer sobre el título.
  function salpicar(x, y, rgb) {
    const gotas = Array.from({ length: 7 }, (_, k) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("fill", `rgb(${rgb.join(",")})`);
      salpicadura.append(c);
      const ang = -Math.PI * (0.12 + (0.76 * k) / 6) + (Math.random() - 0.5) * 0.3;
      return { c, ang, vel: 2.2 + Math.random() * 2.4, tam: r * (0.25 + Math.random() * 0.3) };
    });
    const inicio = performance.now();
    const paso = (ahora) => {
      const t = (ahora - inicio) / 600;
      gotas.forEach((g) => {
        const d = g.vel * t * 22;
        g.c.setAttribute("cx", x + Math.cos(g.ang) * d);
        g.c.setAttribute("cy", y + Math.sin(g.ang) * d + 30 * t * t);
        g.c.setAttribute("r", Math.max(0, g.tam * (1 - t)));
      });
      if (t < 1) requestAnimationFrame(paso);
      else gotas.forEach((g) => g.c.remove());
    };
    requestAnimationFrame(paso);
  }

  const poner = (el, a) => Object.entries(a).forEach(([k, v]) => el.setAttribute(k, v));
  const ocultar = () => [origen, cuello, cuello2, resto, resto2].forEach((c) => c.setAttribute("r", 0)) || poner(cuerpo, { rx: 0, ry: 0 });

  // Velocidad del scroll (para estirar la gota) y un temblor que se apaga solo.
  let yAnterior = scrollY;
  let vel = 0;
  let pedido = false;
  let primero = true;

  function cuadro(ahora) {
    pedido = false;
    const dy = scrollY - yAnterior;
    yAnterior = scrollY;
    vel = lerp(vel, dy, 0.25);
    const alto = innerHeight;
    // Dónde está la gota en la página. Del nombre al primer proyecto baja proporcional al scroll
    // (arriba de todo queda colgando de la "k"); después cae a la altura del 42 % de la pantalla,
    // así baja al ritmo en que bajás y llega a cada título cuando está a esa altura.
    const linea = alto * 0.42;
    const primero0 = tramos[0];
    const s1 = primero0 ? Math.max(1, primero0.hasta.y - linea) : 1;
    const docY = primero0 && scrollY < s1 ? lerp(primero0.desde.y, primero0.hasta.y, scrollY / s1) : scrollY + linea;

    // Títulos que la gota ya pasó: llenos (sin animar los que ya no se ven).
    for (const t of tramos) {
      if (docY >= t.hasta.y && !llenos.has(t.titulo)) {
        const enPantalla = t.hasta.y > scrollY && t.hasta.y < scrollY + alto;
        llenar(t, enPantalla && !primero);
      }
    }
    primero = false;

    // Tramo actual: el primero cuyo título todavía no se alcanzó.
    const tramo = tramos.find((t) => docY < t.hasta.y);
    if (!tramo || docY < tramo.desde.y - r * 2) {
      // Antes de que nazca (o después del último título): sólo la gota colgando, si se ve.
      ocultar();
      if (tramo && tramo.i === 0) colgar(tramo, 0);
      return seguir();
    }
    colgar(tramo, Math.max(0, docY - tramo.desde.y));
    seguir();
  }

  // Dibuja la gota del tramo: colgando del origen, desprendiéndose o cayendo.
  function colgar(tramo, d) {
    const { desde, hasta, i } = tramo;
    const total = Math.max(1, hasta.y - desde.y);
    const p = limitar(d / total);
    const color = mezcla(colores[i] ?? colores[0], colores[i + 1] ?? colores[0], suave(p));
    liquido.setAttribute("fill", color);
    const ox = desde.x - scrollX;
    const oy = desde.y - scrollY;
    const COLGADA = r * 5; // cuánto se estira antes de soltarse
    const estiron = Math.min(0.7, Math.abs(vel) / 30);

    if (d < COLGADA) {
      // Colgando: crece en la base de la letra y se estira hacia abajo.
      const k = d / COLGADA;
      const cy = oy + r * 0.4 + d;
      poner(origen, { cx: ox, cy: oy + r * 0.15, r: r * (0.55 + 0.25 * k) });
      poner(cuello, { cx: ox, cy: lerp(oy, cy, 0.4), r: r * (0.5 - 0.15 * k) });
      poner(cuello2, { cx: ox, cy: lerp(oy, cy, 0.72), r: r * (0.5 - 0.1 * k) });
      poner(cuerpo, { cx: ox, cy, rx: r * (0.7 + 0.3 * k), ry: r * (0.7 + 0.3 * k) * (1 + 0.15 * k) });
      poner(resto, { r: 0 });
      poner(resto2, { r: 0 });
      return;
    }
    // Cayendo: la x va de la letra al título; queda un resto en la letra que se achica.
    const q = limitar((d - COLGADA) / Math.max(1, total - COLGADA));
    const x = lerp(ox, hasta.x - scrollX, suave(q)) + Math.sin(q * Math.PI * 3) * r * 0.6 * (1 - q);
    const y = desde.y + d - scrollY;
    const ry = r * (1 + estiron);
    const rx = r / Math.sqrt(1 + estiron);
    poner(cuerpo, { cx: x, cy: y, rx, ry });
    const suelta = limitar((d - COLGADA) / (r * 6));
    poner(origen, { cx: ox, cy: oy + r * 0.15, r: r * 0.45 * (1 - suelta) });
    poner(cuello, { cx: ox, cy: oy + r * (0.8 + 2 * suelta), r: r * 0.35 * (1 - suelta) });
    poner(cuello2, { cx: x, cy: y - ry * (1.6 + estiron), r: r * 0.32 * (1 - suelta * 0.6) * (estiron > 0.05 ? 1 : 0.4) });
    // Dos gotitas que siguen a la principal cuando se baja rápido.
    poner(resto, { cx: x - vel * 0.2, cy: y - ry * (2.6 + estiron * 2), r: r * 0.28 * Math.min(1, estiron * 3) });
    poner(resto2, { cx: x + vel * 0.1, cy: y - ry * (3.8 + estiron * 3), r: r * 0.18 * Math.min(1, estiron * 3) });
  }

  function seguir() {
    // Mientras haya velocidad, seguir animando (la gota vuelve a su forma sola).
    if (Math.abs(vel) > 0.05) pedir();
  }
  function pedir() {
    if (!pedido) {
      pedido = true;
      requestAnimationFrame(cuadro);
    }
  }

  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", medir);
  addEventListener("load", medir);
  document.fonts?.ready.then(medir);
  new ResizeObserver(() => medir()).observe(document.body);
  new MutationObserver(() => {
    leerColores();
    pedir();
  }).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    leerColores();
    pedir();
  });
  medir();
}

// Arranca cuando termina la entrada (la esfera ya llegó a la "k") o enseguida si no hay entrada.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const listo = () => !raiz.classList.contains("con-intro");
  if (listo()) iniciar();
  else {
    const obs = new MutationObserver(() => {
      if (listo()) {
        obs.disconnect();
        iniciar();
      }
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ["class"] });
  }
}
