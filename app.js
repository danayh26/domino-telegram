const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();

  const user = tg.initDataUnsafe?.user;
  document.getElementById("saludo").textContent =
    user ? `Hola, ${user.first_name}` : "Hola, jugador";
  document.getElementById("estado").textContent = "Mini App conectada";
} else {
  document.getElementById("saludo").textContent = "Modo navegador";
  document.getElementById("estado").textContent = "Abre esto desde Telegram para ver el SDK";
}
