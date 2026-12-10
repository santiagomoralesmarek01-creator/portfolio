// La gota: nace en la "k" de Marek (donde termina la entrada) y, al empezar a bajar, se suelta
// y vuela hasta el riel del costado, donde pasa a ser la bola del recorrido: una gota líquida
// que baja con el scroll, se estira con la velocidad y tiembla al frenar. Cuando el título de
// un proyecto llega a la mitad de la pantalla, la gota del riel suelta una gotita que salta
// hasta su primera letra, salpica y lo llena de color. Nada queda dibujado sobre la página.
// Cada gota va en su propia capa chiquita, movida con transform, para que se vea fluida.
// Con "reducir movimiento" no se carga: los títulos y la bola del riel quedan como siempre.

const raiz = document.documentElement;
const SVG = "http://www.w3.org/2000/svg";

const titulos = [...document.querySelectorAll("article.caso .caso-titulo")];
const marek = document.querySelector(".hero-name em");
const nav = document.querySelector(".recorrido");

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// Pie de la última letra de un elemento (en coordenadas del documento): la base de la letra,
// un poco antes de su borde derecho. La entrada (intro3d.js) lo usa para llegar a la "k".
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
  // Si el texto se está animando (GSAP lo mueve), se descuenta ese corrimiento.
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
  return limitar(tam * 0.05, 6, 10);
}

// Forma de gota: panza redonda de radio r centrada en (0, 0) y punta hacia arriba, a "largo"
// del centro. Se rota para que la punta quede detrás del movimiento.
function formaGota(r, largo) {
  const t = Math.max(r * 1.25, largo);
  return `M0 ${-t} C ${r * 0.18} ${-t * 0.62} ${r} ${-r * 0.62} ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 C ${-r} ${-r * 0.62} ${-r * 0.18} ${-t * 0.62} 0 ${-t} Z`;
}
const redondo = (v) => Math.round(v * 4) / 4;

// Una capa chiquita fija a la pantalla con una forma adentro, que se mueve con transform.
function capa(clase, lado = 90) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `gota-sola ${clase}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", lado);
  svg.setAttribute("height", lado);
  svg.setAttribute("viewBox", `${-lado / 2} ${-lado / 2} ${lado} ${lado}`);
  svg.innerHTML = '<path d="" />';
  document.body.append(svg);
  const path = svg.querySelector("path");
  return {
    svg,
    mover(x, y, giro, forma, color, escalaX = 1) {
      svg.style.transform = `translate3d(${x - lado / 2}px, ${y - lado / 2}px, 0)`;
      svg.style.visibility = "visible";
      if (path.dataset.forma !== forma) {
        path.setAttribute("d", forma);
        path.dataset.forma = forma;
      }
      path.setAttribute("transform", `rotate(${giro.toFixed(1)}) scale(${escalaX.toFixed(3)} 1)`);
      path.setAttribute("fill", color);
    },
    esconder() {
      svg.style.visibility = "hidden";
    },
  };
}

function iniciar() {
  if (!marek || !titulos.length || !nav) return;
  raiz.classList.add("gota-activa");

  const gota = capa("gota-principal");
  const resto = capa("gota-resto", 40); // lo que queda en la "k" al soltarse

  // Colores: el acento, el de la bola del riel (cambia por sección) y el de cada proyecto.
  const muestra = document.createElement("span");
  muestra.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  nav.append(muestra);
  const leer = (valor) => {
    muestra.style.color = valor;
    return getComputedStyle(muestra).color;
  };
  let colorAcento = "";
  let colorRiel = "";
  const colorTitulo = new Map();
  const leerColores = () => {
    colorAcento = leer("var(--hi)");
    colorRiel = leer("var(--bola-color)");
    titulos.forEach((t) => colorTitulo.set(t, leer(getComputedStyle(t.closest(".caso")).getPropertyValue("--acento") || "var(--hi)")));
  };
  const mezclar = (a, b, t) => {
    const ca = a.match(/\d+(\.\d+)?/g).map(Number);
    const cb = b.match(/\d+(\.\d+)?/g).map(Number);
    return `rgb(${ca.slice(0, 3).map((v, i) => Math.round(lerp(v, cb[i], t))).join(",")})`;
  };

  let pieK = null;
  let r = 8;
  let rRiel = 7;
  function medir() {
    r = radioGota();
    rRiel = innerWidth >= 1360 ? 9 : innerWidth >= 720 ? 7 : 5;
    pieK = pieDeLetra(marek);
    leerColores();
    pedir();
  }

  // Cuánto scroll hace falta para soltarse de la "k" y para llegar al riel.
  const SUELTA = () => r * 4;
  const LLEGA = () => Math.max(220, innerHeight * 0.3);

  // Dónde está la bola del riel (en la pantalla).
  const enRiel = () => {
    const caja = nav.getBoundingClientRect();
    const e = nav.estadoBola ?? { y: 0, estiramiento: 0 };
    return { x: caja.left, y: caja.top + e.y, estiramiento: e.estiramiento };
  };

  // Temblor: al frenar o al soltar una gotita, la gota se ensancha y angosta un momento.
  let temblor = { desde: -1e9, fuerza: 0 };
  const temblar = (fuerza) => {
    temblor = { desde: performance.now(), fuerza };
    pedir();
  };
  nav.addEventListener("bote", () => temblar(0.22));
  nav.addEventListener("bola", () => pedir());
  nav.addEventListener("color", () => {
    colorRiel = leer("var(--bola-color)");
    pedir();
  });

  // Títulos ya llenos y gotitas en vuelo.
  const llenos = new Set();
  const vuelos = [];

  // Llenar un título de color desde un punto (en coordenadas del documento).
  function llenar(t, punto, animado) {
    if (llenos.has(t)) return;
    llenos.add(t);
    const caja = t.getBoundingClientRect();
    const gx = punto.x - scrollX - caja.left;
    const gy = punto.y - scrollY - caja.top;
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
      const p = limitar((ahora - inicio) / 1100);
      t.style.setProperty("--gr", `${total * (1 - (1 - p) ** 3)}px`);
      if (p < 1) requestAnimationFrame(paso);
      else t.classList.add("gota-llena");
    };
    requestAnimationFrame(paso);
    salpicar(punto, colorTitulo.get(t));
  }

  // Gotitas que saltan al caer sobre el título (en su propia capa, en el documento).
  function salpicar(punto, color) {
    const lado = 140;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "gota-salpicadura");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", lado);
    svg.setAttribute("height", lado);
    svg.setAttribute("viewBox", `${-lado / 2} ${-lado / 2} ${lado} ${lado}`);
    svg.style.transform = `translate(${punto.x - lado / 2}px, ${punto.y - lado / 2}px)`;
    document.body.append(svg);
    const gotas = Array.from({ length: 7 }, (_, k) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("fill", color);
      svg.append(c);
      const ang = -Math.PI * (0.12 + (0.76 * k) / 6) + (Math.random() - 0.5) * 0.3;
      return { c, ang, vel: 2.2 + Math.random() * 2.2, tam: r * (0.22 + Math.random() * 0.25) };
    });
    const inicio = performance.now();
    const paso = (ahora) => {
      const t = (ahora - inicio) / 600;
      gotas.forEach((g) => {
        const d = g.vel * t * 20;
        g.c.setAttribute("cx", Math.cos(g.ang) * d);
        g.c.setAttribute("cy", Math.sin(g.ang) * d + 28 * t * t);
        g.c.setAttribute("r", Math.max(0, g.tam * (1 - t)));
      });
      if (t < 1) requestAnimationFrame(paso);
      else svg.remove();
    };
    requestAnimationFrame(paso);
  }

  // Soltar una gotita desde el riel hasta la primera letra del título.
  function lanzar(t, desde) {
    const caja = t.getBoundingClientRect();
    const tam = parseFloat(getComputedStyle(t).fontSize);
    const hasta = { x: caja.left + tam * 0.32 + scrollX, y: caja.top + tam * 0.28 + scrollY };
    const inicio = { x: desde.x + scrollX, y: desde.y + scrollY };
    vuelos.push({ t, inicio, hasta, desde: performance.now(), dur: 650, capa: capa("gota-vuela", 60) });
    llenos.add(t); // reservado: se llena al llegar
    temblar(0.35);
  }

  let pedido = false;
  let primeraVez = true;
  function cuadro(ahora) {
    pedido = false;
    if (!pieK) return;
    let seguir = false;
    const s = scrollY;
    const alto = innerHeight;
    const riel = enRiel();
    const suelta = SUELTA();
    const llega = LLEGA();
    const kx = pieK.x - scrollX;
    const ky = pieK.y - scrollY;

    // Temblor que se apaga solo.
    const tt = (ahora - temblor.desde) / 1000;
    const tiembla = tt < 0.9 ? temblor.fuerza * Math.sin(tt * 26) * Math.exp(-tt * 5) : 0;
    if (tt < 0.9) seguir = true;

    if (s < suelta) {
      // Colgando de la "k": la punta pegada a la letra; crece y se estira con el scroll.
      const k = s / suelta;
      const rr = r * (0.7 + 0.3 * k);
      const cy = ky + r * 0.9 + s * 0.9;
      gota.mover(kx, cy, 0, formaGota(redondo(rr), redondo(cy - ky)), colorAcento, 1 + tiembla);
      resto.esconder();
    } else if (s < llega) {
      // Soltándose y volando hacia el riel, por un arco; se achica hasta el tamaño de la bola.
      const p = suave((s - suelta) / (llega - suelta));
      const a = { x: kx, y: ky + r * 0.9 + suelta * 0.9 };
      const c = { x: lerp(a.x, riel.x, 0.15), y: Math.max(a.y, riel.y) + 40 };
      const q = (u) => ({
        x: (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * riel.x,
        y: (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * riel.y,
      });
      const pt = q(p);
      const sig = q(Math.min(1, p + 0.02));
      const giro = (Math.atan2(sig.y - pt.y, sig.x - pt.x) * 180) / Math.PI - 90;
      const rr = lerp(r, rRiel, p);
      gota.mover(pt.x, pt.y, giro, formaGota(redondo(rr), redondo(rr * (1.9 - 0.5 * p))), mezclar(colorAcento, colorRiel, p));
      // Lo que queda en la "k" se achica.
      const quedo = 1 - limitar((s - suelta) / (r * 6));
      if (quedo > 0) resto.mover(kx, ky + r * 0.2, 0, formaGota(redondo(r * 0.4 * quedo), redondo(r * 0.5 * quedo)), colorAcento);
      else resto.esconder();
    } else {
      // En el riel: la gota es la bola. Se estira con la velocidad (la punta hacia atrás del
      // movimiento) y tiembla al frenar o al soltar una gotita.
      const e = riel.estiramiento ?? 0;
      gota.mover(riel.x, riel.y, 0, formaGota(redondo(rRiel / Math.sqrt(1 + e * 0.6)), redondo(rRiel * (1.35 + e * 2.6))), colorRiel, 1 + tiembla);
      resto.esconder();
    }

    // Títulos: cuando uno llega a la mitad de la pantalla, la gota del riel le tira una gotita.
    // Los que ya quedaron arriba (por un salto con un link o la bola) se llenan directo.
    for (const t of titulos) {
      if (llenos.has(t)) continue;
      const caja = t.getBoundingClientRect();
      if (caja.bottom < 0 || (primeraVez && caja.top < alto * 0.55)) {
        const tam = parseFloat(getComputedStyle(t).fontSize);
        llenar(t, { x: caja.left + tam * 0.32 + scrollX, y: caja.top + tam * 0.28 + scrollY }, false);
      } else if (caja.top < alto * 0.55 && s >= llega) {
        lanzar(t, riel);
      }
    }
    primeraVez = false;

    // Gotitas en vuelo: un arco del riel a la letra, con la punta hacia atrás.
    for (let k = vuelos.length - 1; k >= 0; k--) {
      const v = vuelos[k];
      const p = limitar((ahora - v.desde) / v.dur);
      const salto = Math.min(160, Math.abs(v.hasta.x - v.inicio.x) * 0.35 + 40);
      const lugar = (u) => ({
        x: lerp(v.inicio.x, v.hasta.x, u),
        y: lerp(v.inicio.y, v.hasta.y, u) - Math.sin(Math.PI * u) * salto,
      });
      const u = suave(p);
      const pt = lugar(u);
      const sig = lugar(suave(Math.min(1, p + 0.03)));
      const giro = (Math.atan2(sig.y - pt.y, sig.x - pt.x) * 180) / Math.PI - 90;
      v.capa.mover(pt.x - scrollX, pt.y - scrollY, giro, formaGota(redondo(rRiel * 0.75), redondo(rRiel * 1.7)), mezclar(colorRiel, colorTitulo.get(v.t), u));
      if (p >= 1) {
        v.capa.svg.remove();
        vuelos.splice(k, 1);
        llenos.delete(v.t);
        llenar(v.t, v.hasta, true);
      } else seguir = true;
    }

    if (seguir) pedir();
  }

  function pedir() {
    if (!pedido) {
      pedido = true;
      requestAnimationFrame(cuadro);
    }
  }

  let espera;
  const remedir = () => {
    clearTimeout(espera);
    espera = setTimeout(medir, 150);
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", remedir);
  addEventListener("load", remedir);
  document.fonts?.ready.then(remedir);
  new ResizeObserver(remedir).observe(document.body);
  const alCambiarTema = () => {
    leerColores();
    pedir();
  };
  new MutationObserver(alCambiarTema).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", alCambiarTema);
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
