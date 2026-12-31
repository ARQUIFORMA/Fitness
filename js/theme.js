// Script clásico en <head>: aplica el tema elegido antes de pintar.
try {
  const theme = localStorage.getItem('fitness.theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* almacenamiento bloqueado: se sigue el sistema */ }
