// 1. تشغيل قائمة التنقل في الهاتف
const menu = document.getElementById("menu");
const nav = document.getElementById("nav");
menu.addEventListener("click", () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));

// 2. حاسبة الشحن + نظام التتبع (صفحة contact)
const quote = document.getElementById("quoteForm");
if (quote) {
  const $ = id => document.getElementById(id);
  // قيم تعليمية وليست أسعار DHL
  const routes = {
    local: { name: "داخل العراق", base: 4000, rate: 2000 },
    regional: { name: "دول المنطقة", base: 12000, rate: 6000 },
    international: { name: "وجهة دولية", base: 25000, rate: 10000 }
  };
  const money = num => Math.round(num).toLocaleString("en-US") + " د.ع";
  const kg = num => Number(num.toFixed(2)).toLocaleString("en-US") + " كغم";
  const params = new URLSearchParams(location.search);
  const initialRoute = params.get("route");
  if (Object.hasOwn(routes, initialRoute)) $("route").value = initialRoute;

  // يُحفظ رقم التتبع والحالة والوجهة فقط (بلا بيانات شخصية).
  const examples = () => ({
    "LAB-1201": { route: "بغداد ← البصرة", stage: 1 },
    "LAB-1202": { route: "بغداد ← دبي", stage: 2 },
    "LAB-1203": { route: "بغداد ← عمّان", stage: 3 }
  });
  let shipments = examples();
  const storageKey = "cargo_lab_shipments_v1";
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    for (const [key, value] of Object.entries(saved)) {
      if (/^LAB-[A-Z0-9-]+$/.test(key) && value && typeof value.route === "string" &&
          Number.isInteger(value.stage) && value.stage >= 0 && value.stage <= 3) {
        shipments[key] = value;
      }
    }
  } catch (error) { /* يستمر العمل في الذاكرة إذا تعذر التخزين */ }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(shipments)); } catch (error) {}
  }

  // 3. الوزن الحجمي = الطول × العرض × الارتفاع ÷ 5000
  function calculate() {
    const weight = Number($("weight").value);
    const length = Number($("length").value);
    const width = Number($("width").value);
    const height = Number($("height").value);
    if (!quote.checkValidity()) {
      for (const id of ["actual","volumetric","charged","transport","packCost","total"]) $(id).textContent = "—";
      $("waybill").hidden = true;
      return null;
    }
    const volume = length * width * height / 5000;
    const charged = Math.ceil(Math.max(weight, volume) * 2) / 2;
    const route = routes[$("route").value];
    const transport = Math.round((route.base + route.rate * charged) * Number($("speed").value));
    const packing = Number($("packing").value);
    const total = transport + packing;
    $("actual").textContent = kg(weight);
    $("volumetric").textContent = kg(volume);
    $("charged").textContent = kg(charged);
    $("transport").textContent = money(transport);
    $("packCost").textContent = money(packing);
    $("total").textContent = money(total);
    $("waybill").hidden = true;
    return { total, route, charged };
  }
  quote.addEventListener("input", calculate);
  quote.addEventListener("change", calculate);
  calculate();

  // 4. إنشاء رقم تتبع جديد وربطه بالبوليصة
  let created = "";
  quote.addEventListener("submit", event => {
    event.preventDefault();
    const info = calculate();
    if (!info) return;
    created = "LAB-" + Date.now().toString(36).toUpperCase();
    shipments[created] = { route: "العراق ← " + info.route.name, stage: 0 };
    save();
    $("waybillText").textContent = [created, info.route.name, "الوزن المحتسب: " + kg(info.charged),
      "السعر التجريبي: " + money(info.total), "ليست بوليصة فعلية ولا طلب شحن."].join("\n");
    $("waybill").hidden = false;
  });
  $("trackCreated").addEventListener("click", () => { $("trackingCode").value = created; displayTracking(); });
  $("printBill").addEventListener("click", () => {
    document.body.classList.add("printing");
    window.print();
    document.body.classList.remove("printing");
  });

  // 5. تغيير مراحل التتبع وعرضها باستعمال DOM
  const states = ["تم استلام الشحنة","في مركز الفرز","في طريق التسليم","تم التسليم"];
  let active = "";
  function displayTracking() {
    const code = $("trackingCode").value.trim().toUpperCase();
    const data = Object.hasOwn(shipments, code) ? shipments[code] : null;
    if (!data) {
      active = "";
      $("trackingResult").hidden = true;
      $("trackMessage").textContent = "لم يتم العثور على رقم تجريبي. جرب LAB-1201.";
      return;
    }
    active = code;
    $("trackMessage").textContent = "محاكاة محلية — لا تمثل حالة شحنة حقيقية.";
    $("trackingResult").hidden = false;
    $("trackNumber").textContent = code;
    $("trackRoute").textContent = data.route;
    $("trackBadge").textContent = states[data.stage];
    $("progress").value = data.stage + 1;
    document.querySelectorAll("#timeline li").forEach((li, index) => {
      li.classList.toggle("done", index <= data.stage);
      li.classList.toggle("current", index === data.stage);
      if (index === data.stage) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    $("advance").disabled = data.stage === 3;
    $("advance").textContent = data.stage === 3 ? "اكتملت المحاكاة" : "محاكاة المرحلة التالية";
  }
  $("trackForm").addEventListener("submit", event => { event.preventDefault(); displayTracking(); });
  document.querySelectorAll("[data-code]").forEach(button => button.addEventListener("click", () => {
    $("trackingCode").value = button.dataset.code;
    displayTracking();
  }));
  $("advance").addEventListener("click", () => {
    if (active && shipments[active].stage < 3) {
      // تثبيت الرقم المعروض حتى لو عُدّل حقل البحث قبل النقر.
      shipments[active].stage++;
      $("trackingCode").value = active;
      save();
      displayTracking();
    }
  });
  $("clearData").addEventListener("click", () => {
    shipments = examples();
    created = ""; active = "";
    save();
    $("waybill").hidden = true;
    $("trackingResult").hidden = true;
    $("trackingCode").value = "";
    $("trackMessage").textContent = "تمت إعادة ضبط المحاكاة.";
  });
  if (params.has("tracking")) { $("trackingCode").value = params.get("tracking"); displayTracking(); }
}

// 6. نموذج التواصل: تحقق محلي، لا إرسال أو تخزين للمعلومات.
const contact = document.getElementById("contactForm");
if (contact) contact.addEventListener("submit", event => {
  event.preventDefault();
  if (contact.checkValidity()) document.getElementById("contactStatus").textContent =
    "تم التحقق من الحقول بنجاح. لا تُرسل الرسالة فعليًا.";
});
