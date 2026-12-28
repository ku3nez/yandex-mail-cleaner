(() => {
  const originalAttachShadow = Element.prototype.attachShadow;
  if (typeof originalAttachShadow !== "function") return;

  const notifyShadowAttached = (host) => {
    try {
      host.dispatchEvent(
        new Event("ymc:shadow-attached", { bubbles: true, composed: true })
      );
    } catch {
      // Ignore event dispatch errors on restricted elements
    }
  };

  Element.prototype.attachShadow = function attachShadow(init) {
    let root;
    try {
      if (init && init.mode === "closed") {
        root = originalAttachShadow.call(this, { ...init, mode: "open" });
        try {
          this.setAttribute("data-ymc-closed-shadow", "1");
        } catch {
          // Ignore attribute errors on exotic elements
        }
        notifyShadowAttached(this);
        return root;
      }
    } catch {
      // Fall back to the original attachShadow call
    }

    root = originalAttachShadow.call(this, init);
    notifyShadowAttached(this);
    return root;
  };
})();
