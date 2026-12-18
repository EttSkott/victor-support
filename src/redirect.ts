import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

// Keep this callback independent of the app, its router and all tenant data.
broadcastResponseToMainFrame().catch(() => {
  document.body.textContent =
    'Kunde inte slutföra inloggningen. Stäng fönstret och försök igen i supportverktyget.'
})
