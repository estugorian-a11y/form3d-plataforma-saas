/**
 * Places a configurator inside every element with a data-form3d attribute.
 *
 *   <div data-form3d="TOKEN" style="height: 600px"></div>
 *   <script src="https://your-form3d-host/embed.js" async></script>
 *
 * Events on the element: "form3d:ready", and "form3d:change" with the current choices in event.detail.
 * Form3D.conversion("TOKEN", { label: "Quote requested", value: 1200 }) records a conversion.
 */
(function () {
  "use strict";
  if (window.Form3D) return;
  var origin = new URL(document.currentScript.src).origin;
  var frames = {};

  function mount(element) {
    var token = element.getAttribute("data-form3d");
    if (!token || !/^[\w-]+$/.test(token) || element.querySelector("iframe")) return;
    var frame = document.createElement("iframe");
    frame.src = origin + "/embed/" + token;
    frame.title = element.getAttribute("data-title") || "3D configurator";
    frame.allow = "fullscreen";
    frame.loading = "lazy";
    frame.style.cssText = "display:block;width:100%;height:100%;border:0";
    if (!element.style.height && element.clientHeight < 200) element.style.height = "600px";
    element.appendChild(frame);
    (frames[token] = frames[token] || []).push({ frame: frame, element: element });
  }

  function scan() {
    document.querySelectorAll("[data-form3d]").forEach(mount);
  }

  window.addEventListener("message", function (event) {
    var data = event.data;
    if (event.origin !== origin || !data || data.source !== "form3d") return;
    (frames[data.token] || []).forEach(function (item) {
      if (item.frame.contentWindow !== event.source) return;
      item.element.dispatchEvent(new CustomEvent("form3d:" + data.type, { bubbles: true, detail: data.detail }));
    });
  });

  window.Form3D = {
    /** Call after adding elements to the page. */
    scan: scan,
    conversion: function (token, details) {
      var item = (frames[token] || [])[0];
      if (!item) return;
      details = details || {};
      item.frame.contentWindow.postMessage({ source: "form3d", type: "conversion", label: details.label, value: details.value }, origin);
    },
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan);
  else scan();
})();
