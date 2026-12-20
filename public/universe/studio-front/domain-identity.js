/* Adult studio homepage only; no storage, telemetry or cross-site state. */
if (['lityfied.com','www.lityfied.com'].includes(window.location.hostname) && ['/','/index.html'].includes(window.location.pathname)) document.documentElement.dataset.propertyIdentity='lityfied-studio';
