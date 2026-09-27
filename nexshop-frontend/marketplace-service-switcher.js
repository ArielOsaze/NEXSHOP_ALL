/* Mobile service switcher: mirror the live catalogue facets, never invent categories. */
(function () {
    "use strict";
    var trigger = document.getElementById("mktServiceSwitcher");
    var dialog = document.getElementById("mktServiceDialog");
    var list = document.getElementById("mktServiceOptions");
    var source = document.getElementById("catFilterWrap");
    if (!trigger || !dialog || !list || !source) return;

    function sync() {
        var categories = Array.from(source.querySelectorAll(".cat-btn"));
        list.replaceChildren();
        categories.forEach(function (original) {
            var button = document.createElement("button");
            button.type = "button";
            button.className = "mkt-service-option";
            button.setAttribute("aria-pressed", original.getAttribute("aria-pressed") || "false");
            button.textContent = original.querySelector(".cat-btn-label")?.textContent || "";
            var count = original.querySelector(".cat-btn-count")?.textContent;
            if (count) {
                var badge = document.createElement("span");
                badge.className = "mkt-service-option__count";
                badge.textContent = count;
                button.appendChild(badge);
            }
            button.addEventListener("click", function () {
                dialog.close();
                original.click(); // Existing route/filter handler owns all navigation.
            });
            list.appendChild(button);
        });
        trigger.disabled = categories.length === 0;
    }
    new MutationObserver(sync).observe(source, { childList: true });
    sync();
    trigger.addEventListener("click", function () { dialog.showModal(); });
    dialog.querySelector(".mkt-service-dialog__close").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("click", function (event) {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", function () { trigger.focus({ preventScroll: true }); });
})();
