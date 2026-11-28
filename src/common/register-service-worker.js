const manifestLink = /** @type {HTMLLinkElement | null} */ (
  document.querySelector('link[rel="manifest"]')
);

if ("serviceWorker" in navigator && location.protocol !== "file:" && manifestLink) {
  const serviceWorkerUrl = new URL("../sw.js", import.meta.url);
  const appScope = new URL("./", manifestLink.href);
  const previousPortalScope = new URL("./", serviceWorkerUrl);

  window.addEventListener("load", () => {
    navigator.serviceWorker.getRegistrations()
      .then(async (registrations) => {
        const previousRegistration = registrations.find((registration) => (
          registration.scope === previousPortalScope.href
          && [registration.active, registration.waiting, registration.installing]
            .some((worker) => worker?.scriptURL === serviceWorkerUrl.href)
        ));

        if (previousRegistration) {
          await previousRegistration.unregister();
        }

        return navigator.serviceWorker.register(serviceWorkerUrl, { scope: appScope.href });
      })
      .catch((error) => {
        console.error("オフライン機能を有効にできませんでした。", error);
      });
  });
}
