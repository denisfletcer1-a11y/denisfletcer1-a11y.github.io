(() => {
  const OPTION_DATA = {
    console: { label: "Рулевая консоль", price: 18000 },
    engine: { label: "Подвесной мотор", price: 46000 },
    bimini: { label: "Тент-бимини", price: 12500 },
    oars: { label: "Вёсла и уключины", price: 6500 },
    trailer: { label: "Прицеп", price: 24000 }
  };
  const BASE = 119000;
  const money = n => new Intl.NumberFormat("ru-RU").format(n) + " ₽";

  window.setTimeout(() => {
    if (document.documentElement.dataset.configuratorReady === "true") return;

    const viewer = document.getElementById("viewer");
    const loading = document.getElementById("loading");
    const error = document.getElementById("viewerError");
    viewer.classList.add("static-fallback");
    viewer.style.setProperty("--preview-image", 'url("./assets/scow-preview.png")');
    loading.classList.add("done");
    error.hidden = false;
    error.textContent = "В этом просмотрщике 3D-модуль не запустился. Здесь доступен рендер лодки, опции и смета; полный 3D-просмотр — в браузере с поддержкой WebGL и ES-модулей.";

    const options = new Set();
    const open = { bow: false, console: false };
    function updateSummary() {
      let total = BASE;
      let html = '<div class="summary-row"><span>Базовая модель</span><b>' + money(BASE) + '</b></div>';
      options.forEach(name => {
        total += OPTION_DATA[name].price;
        html += '<div class="summary-row"><span>' + OPTION_DATA[name].label + '</span><b>+' + money(OPTION_DATA[name].price) + '</b></div>';
      });
      document.getElementById("summaryList").innerHTML = html;
      document.getElementById("totalPrice").textContent = money(total);
      document.getElementById("buildCount").textContent = options.size;
    }
    function setHatch(which) {
      open[which] = !open[which];
      const state = document.getElementById(which === "bow" ? "bowState" : "consoleState");
      if (state) state.textContent = open[which] ? (which === "bow" ? "Закрыть крышку" : "Закрыть дверцу") : (which === "bow" ? "Открыть крышку" : "Открыть дверцу");
    }

    document.querySelectorAll("[data-option]").forEach(button => button.addEventListener("click", () => {
      const name = button.dataset.option;
      if (options.has(name)) options.delete(name); else options.add(name);
      button.setAttribute("aria-pressed", String(options.has(name)));
      if (name === "console") {
        document.getElementById("consoleDoorBtn").disabled = !options.has(name);
        document.getElementById("consoleState").textContent = options.has(name) ? "Открыть дверцу" : "Добавьте консоль";
      }
      if (name === "engine") {
        const engine = document.getElementById("engineBtn");
        engine.disabled = !options.has(name);
        document.getElementById("engineLabel").textContent = options.has(name) ? "Запустить мотор" : "Сначала добавьте мотор";
        engine.classList.remove("running");
      }
      updateSummary();
    }));
    document.querySelectorAll("[data-hatch]").forEach(button => button.addEventListener("click", () => {
      const which = button.dataset.hatch;
      if (which === "console" && !options.has("console")) return;
      setHatch(which);
    }));
    document.getElementById("engineBtn").addEventListener("click", () => {
      const engine = document.getElementById("engineBtn");
      const running = engine.classList.toggle("running");
      document.getElementById("engineLabel").textContent = running ? "Мотор работает · выключить" : "Запустить мотор";
    });
    document.querySelectorAll(".swatch").forEach(button => button.addEventListener("click", () => {
      document.querySelectorAll(".swatch").forEach(el => el.classList.toggle("active", el === button));
    }));
    document.getElementById("resetBtn").addEventListener("click", () => {
      options.clear();
      document.querySelectorAll("[data-option]").forEach(button => button.setAttribute("aria-pressed", "false"));
      document.getElementById("consoleDoorBtn").disabled = true;
      document.getElementById("consoleState").textContent = "Добавьте консоль";
      document.getElementById("engineBtn").disabled = true;
      document.getElementById("engineBtn").classList.remove("running");
      document.getElementById("engineLabel").textContent = "Сначала добавьте мотор";
      updateSummary();
    });
    document.getElementById("printBtn").addEventListener("click", () => window.print());
    document.getElementById("shareBtn").addEventListener("click", async () => {
      const url = new URL(location.href);
      url.searchParams.set("options", Array.from(options).join(","));
      try { await navigator.clipboard.writeText(url.href); } catch { /* clipboard may be unavailable */ }
    });
    document.getElementById("helpBtn").addEventListener("click", () => document.getElementById("helpDialog").showModal());
    updateSummary();
  }, 4500);
})();
